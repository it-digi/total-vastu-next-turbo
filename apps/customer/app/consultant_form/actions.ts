"use server"

import { createHash } from "node:crypto"
import { headers } from "next/headers"
import { createElement } from "react"
import { render, toPlainText } from "react-email"
import { assertSealKey, seal } from "@repo/db/sealed"
import { ConsultantApplicationEmail } from "../../emails/consultant-application"
import { FIELDS, RULES, type Field, type Values } from "../../components/consultant-form/rules"
import { formKeyOk } from "../../lib/consultant-form"
import { log } from "../../lib/logger"
import { createAdminClient } from "../../lib/supabase/admin"

export type ApplicationResult = { ok: true } | { ok: false; error: string; field?: Field }

const FAILED = "Sorry, we could not save your details. Please try again in a few minutes."
const PER_VISITOR_PER_DAY = 3
const ALL_PER_HOUR = 40
const ATTEMPT_WINDOW_MS = 10 * 60_000
const MAX_ATTEMPTS = 10

// Cheap first line against floods, per server instance; the database counts below hold across instances.
const attempts = new Map<string, number[]>()

function allowAttempt(ip: string) {
  const now = Date.now()
  if (attempts.size > 5_000) for (const [k, t] of attempts) if (now - (t.at(-1) ?? 0) >= ATTEMPT_WINDOW_MS) attempts.delete(k)
  const recent = (attempts.get(ip) ?? []).filter((t) => now - t < ATTEMPT_WINDOW_MS)
  const ok = recent.length < MAX_ATTEMPTS
  if (ok) recent.push(now)
  attempts.set(ip, recent)
  return ok
}

/** Same rule as the contact form: x-real-ip from the host's proxy, else the LAST x-forwarded-for entry (never the first). */
async function clientIp() {
  const h = await headers()
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown"
}

/**
 * Save a consultant application. Public (the form is not behind sign-in), so nothing from the browser is trusted:
 * every field is checked again here. PAN, Aadhaar and the account number are encrypted before they leave this server.
 * Never log any submitted value: ids and counts only.
 */
export async function submitApplication(input: Partial<Record<Field | "website" | "key", string>>): Promise<ApplicationResult> {
  if (!formKeyOk(input?.key)) return { ok: false, error: "This form link is not valid. Please use the link Total Vastu sent you." }
  if (input?.website) return { ok: true } // a bot filled the hidden field: pretend it worked

  const values = Object.fromEntries(FIELDS.map((k) => [k, String(input?.[k] ?? "").trim()])) as Values
  values.name = values.name.normalize("NFC").replace(/\s+/g, " ")
  for (const k of FIELDS) {
    const error = RULES[k](values[k], values)
    if (error) return { ok: false, error, field: k }
  }

  const ip = await clientIp()
  if (!allowAttempt(ip)) return { ok: false, error: "Too many attempts. Please wait a few minutes and try again." }

  try {
    assertSealKey()
  } catch (err) {
    log.error("submitApplication", "encryption key is not configured", undefined, err)
    return { ok: false, error: FAILED }
  }

  const db = createAdminClient()
  const visitor = createHash("sha256").update(`consultant-form:${ip}`).digest("hex")
  const since = (ms: number) => new Date(Date.now() - ms).toISOString()
  const [mine, all] = await Promise.all([
    db.from("consultant_applications").select("id", { count: "exact", head: true }).eq("visitor", visitor).gte("created_at", since(24 * 3600_000)),
    db.from("consultant_applications").select("id", { count: "exact", head: true }).gte("created_at", since(3600_000)),
  ])
  if (mine.error || all.error) {
    log.error("submitApplication", "rate limit lookup failed", undefined, mine.error ?? all.error)
    return { ok: false, error: FAILED }
  }
  if ((mine.count ?? 0) >= PER_VISITOR_PER_DAY) return { ok: false, error: "We have already received your details. Our team will contact you soon." }
  if ((all.count ?? 0) >= ALL_PER_HOUR) {
    log.warn("submitApplication", "hourly application limit reached", { limit: ALL_PER_HOUR })
    return { ok: false, error: "We are receiving many forms right now. Please try again in an hour." }
  }

  const { data, error } = await db
    .from("consultant_applications")
    .insert({
      full_name: values.name,
      phone: values.phone,
      age: Number(values.age),
      qualification: values.qualification,
      experience_years: Number(values.experienceYears),
      experience_details: values.experienceDetails || null,
      pan_sealed: seal(values.pan),
      pan_last4: values.pan.slice(-4),
      aadhaar_sealed: seal(values.aadhaar),
      aadhaar_last4: values.aadhaar.slice(-4),
      account_holder: values.accountHolder.replace(/\s+/g, " "),
      bank_name: values.bankName.replace(/\s+/g, " "),
      ifsc: values.ifsc,
      account_sealed: seal(values.accountNumber),
      account_last4: values.accountNumber.slice(-4),
      consent_at: new Date().toISOString(),
      visitor,
    })
    .select("id")
    .single()
  if (error) {
    log.error("submitApplication", "insert failed", undefined, error)
    return { ok: false, error: FAILED }
  }
  log.info("submitApplication", "consultant application received", { id: data.id })
  await notifyTeam(data.id, values)
  return { ok: true }
}

/**
 * Emails the application to the same inbox as the landing page contact form (CONTACT_TO_EMAIL, through Resend).
 * The application is already saved, so a failed email is logged and never shown to the applicant: the team still
 * finds it in the admin portal. Identity and bank numbers are masked in the email (see the template).
 */
async function notifyTeam(id: string, v: Values) {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    log.error("submitApplication", "RESEND_API_KEY is not set, application not emailed", { id })
    return
  }
  try {
    const html = await render(
      createElement(ConsultantApplicationEmail, {
        name: v.name,
        phone: v.phone,
        age: v.age,
        qualification: v.qualification,
        experienceYears: v.experienceYears,
        experienceDetails: v.experienceDetails,
        panLast4: v.pan.slice(-4),
        aadhaarLast4: v.aadhaar.slice(-4),
        accountHolder: v.accountHolder.replace(/\s+/g, " "),
        bankName: v.bankName.replace(/\s+/g, " "),
        accountLast4: v.accountNumber.slice(-4),
        ifsc: v.ifsc,
      }),
    )
    const res = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM_EMAIL || "Total Vastu <no-reply@totalvastu.com>",
        to: process.env.CONTACT_TO_EMAIL || "contact@totalvastu.com",
        subject: `New consultant application from ${v.name} | Total Vastu`,
        html,
        text: toPlainText(html),
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) log.error("submitApplication", "Resend rejected the application email", { id, status: res.status }, await res.text())
  } catch (err) {
    log.error("submitApplication", "application email failed", { id }, err)
  }
}
