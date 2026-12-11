"use server"

import { createHash, randomUUID } from "node:crypto"
import { headers } from "next/headers"
import { assertSealKey, seal } from "@repo/db/sealed"
import { FIELDS, RESUME_PATH, RESUME_TYPES, RULES, resumeError, type Field, type Values } from "../../components/consultant-form/rules"
import { formKeyOk } from "../../lib/consultant-form"
import { log } from "../../lib/logger"
import { createAdminClient } from "../../lib/supabase/admin"

export type ApplicationResult = { ok: true } | { ok: false; error: string; field?: Field }

const FAILED = "Sorry, we could not save your details. Please try again in a few minutes."
const PER_VISITOR_PER_DAY = 3
const ALL_PER_HOUR = 40
const ATTEMPT_WINDOW_MS = 10 * 60_000
const MAX_ATTEMPTS = 10

const MAX_UPLOADS = 5
const RESUME_LINK_SECONDS = 30 * 24 * 3600 // the WhatsApp link to a resume works for 30 days

// Cheap first line against floods, per server instance; the database counts below hold across instances.
const attempts = new Map<string, number[]>()
const uploads = new Map<string, number[]>()

function allow(bucket: Map<string, number[]>, ip: string, max: number) {
  const now = Date.now()
  if (bucket.size > 5_000) for (const [k, t] of bucket) if (now - (t.at(-1) ?? 0) >= ATTEMPT_WINDOW_MS) bucket.delete(k)
  const recent = (bucket.get(ip) ?? []).filter((t) => now - t < ATTEMPT_WINDOW_MS)
  const ok = recent.length < max
  if (ok) recent.push(now)
  bucket.set(ip, recent)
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
export async function submitApplication(input: Partial<Record<Field | "website" | "key" | "resumePath", string>>): Promise<ApplicationResult> {
  if (!formKeyOk(input?.key)) return { ok: false, error: "This form link is not valid. Please use the link Total Vastu sent you." }
  if (input?.website) return { ok: true } // a bot filled the hidden field: pretend it worked

  const values = Object.fromEntries(FIELDS.map((k) => [k, String(input?.[k] ?? "").trim()])) as Values
  values.name = values.name.normalize("NFC").replace(/\s+/g, " ")
  for (const k of FIELDS) {
    const error = RULES[k](values[k], values)
    if (error) return { ok: false, error, field: k }
  }

  const ip = await clientIp()
  if (!allow(attempts, ip, MAX_ATTEMPTS)) return { ok: false, error: "Too many attempts. Please wait a few minutes and try again." }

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
      resume_path: input.resumePath && RESUME_PATH.test(input.resumePath) ? input.resumePath : null,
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
  return { ok: true }
}

const LINK_INVALID = "This form link is not valid. Please use the link Total Vastu sent you."
const UPLOAD_FAILED = "Sorry, we could not upload your file. Please try again, or send it to us on WhatsApp."

export type ResumeUpload = { ok: true; path: string; token: string } | { ok: false; error: string }
export type ResumeLink = { ok: true; url: string } | { ok: false; error: string }

/**
 * Step 1 of attaching a profile / resume: a one-time signed upload slot in the private `order-files` bucket, under
 * consultant-applications/<random id>/. The browser then uploads the file straight to storage (no size limit on this
 * server), and the bucket itself enforces the 10 MB limit and the PDF / image types.
 */
export async function startResumeUpload(input: { type?: string; size?: number; key?: string }): Promise<ResumeUpload> {
  if (!formKeyOk(input?.key)) return { ok: false, error: LINK_INVALID }
  const type = String(input?.type ?? "")
  const error = resumeError({ type, size: Number(input?.size) || 0 })
  if (error) return { ok: false, error }
  if (!allow(uploads, await clientIp(), MAX_UPLOADS)) return { ok: false, error: "Too many uploads. Please wait a few minutes and try again." }

  const path = `consultant-applications/${randomUUID()}/resume.${RESUME_TYPES[type]}`
  const { data, error: storageError } = await createAdminClient().storage.from("order-files").createSignedUploadUrl(path)
  if (storageError || !data) {
    log.error("startResumeUpload", "could not create an upload slot", undefined, storageError)
    return { ok: false, error: UPLOAD_FAILED }
  }
  return { ok: true, path: data.path, token: data.token }
}

/** Step 2: a private download link to the uploaded file, for the WhatsApp message. Fails if nothing was uploaded there. */
export async function resumeLink(input: { path?: string; key?: string }): Promise<ResumeLink> {
  if (!formKeyOk(input?.key)) return { ok: false, error: LINK_INVALID }
  const path = String(input?.path ?? "")
  if (!RESUME_PATH.test(path)) return { ok: false, error: UPLOAD_FAILED }
  const { data, error } = await createAdminClient().storage.from("order-files").createSignedUrl(path, RESUME_LINK_SECONDS, { download: true })
  if (error || !data) {
    log.error("resumeLink", "could not sign the resume link", undefined, error)
    return { ok: false, error: UPLOAD_FAILED }
  }
  return { ok: true, url: data.signedUrl }
}
