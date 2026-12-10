"use server"

import { createHash } from "node:crypto"
import { Resolver } from "node:dns/promises"
import { headers } from "next/headers"
import { createElement } from "react"
import { render, toPlainText } from "react-email"
import { emailDomain, FIELDS, RULES, TOPICS, type Field } from "../../components/landing/home/contact-rules"
import { EnquiryEmail } from "../../emails/enquiry"
import { log } from "../../lib/logger"
import { createAdminClient } from "../../lib/supabase/admin"

export type EnquiryResult = { ok: true } | { ok: false; error: string; field?: Field }

const FAILED = "Sorry, we could not send your message. Please try again or call us."
const MAX: Record<Field, number> = { name: 60, phone: 10, email: 254, topic: 40, message: 1000 }
const WAIT_MS = 60_000

const NO_MAIL = "This email address cannot receive mail. Please check it or use another email."
const DNS_TTL_MS = 60 * 60_000
const domainCache = new Map<string, { ok: boolean; at: number }>()

/**
 * Whether a domain can receive email: it has MX records (and not a "null MX", RFC 7505), or failing that an A/AAAA
 * record (RFC 5321 fallback). A lookup that errors for any other reason (DNS outage, timeout) counts as yes,
 * so a network problem never turns away a real enquiry.
 */
async function acceptsMail(domain: string) {
  const cached = domainCache.get(domain)
  if (cached && Date.now() - cached.at < DNS_TTL_MS) return cached.ok
  const dns = new Resolver({ timeout: 3000, tries: 2 })
  const missing = (err: unknown) => ["ENOTFOUND", "ENODATA"].includes((err as { code?: string })?.code ?? "")
  let ok = true
  try {
    const mx = await dns.resolveMx(domain)
    ok = mx.some((r) => r.exchange && r.exchange !== ".")
  } catch (err) {
    if (!missing(err)) log.warn("sendEnquiry", "MX lookup failed, allowing", { domain, code: (err as { code?: string })?.code })
    else {
      const hosts = await Promise.allSettled([dns.resolve4(domain), dns.resolve6(domain)])
      ok = hosts.some((h) => h.status === "fulfilled" && h.value.length > 0) || hosts.every((h) => h.status === "rejected" && !missing(h.reason))
    }
  }
  domainCache.set(domain, { ok, at: Date.now() })
  return ok
}

// Limits are kept in this server's memory (per instance); use a shared store or a captcha if spam gets through.
const lastSent = new Map<string, number>() // one message per visitor per minute
const attempts = new Map<string, number[]>() // submissions per visitor, counted before the DNS lookup
const sentTimes: number[] = [] // all messages, so many visitors (or one with many addresses) cannot flood the inbox
const MAX_ATTEMPTS = 10
const MAX_SENT = 30
const SENT_WINDOW_MS = 10 * 60_000
const BUSY = "We're receiving a lot of messages right now. Please try again in a few minutes, or message us on WhatsApp."

/**
 * The visitor's IP for rate limiting. x-real-ip is set by the hosting proxy; in x-forwarded-for a visitor can prepend
 * any value, so only the last entry (added by the proxy in front of this server) is used. Never use the first.
 */
async function clientIp() {
  const h = await headers()
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown"
}

type Slot = { ok: true; release: () => Promise<void> } | { ok: false; error: string }

/**
 * Reserves a slot in the database, so the limits hold across every server instance and restart. If the database cannot
 * be reached the in-memory limits still apply, so the form keeps working.
 */
async function reserveSlot(ip: string): Promise<Slot> {
  const none = { ok: true as const, release: async () => {} }
  try {
    const db = createAdminClient()
    const visitor = createHash("sha256").update(`enquiry:${ip}`).digest("hex")
    const { data, error } = await db.rpc("enquiry_slot", { p_visitor: visitor, p_max_total: MAX_SENT })
    if (error) throw error
    const row = data?.[0]
    if (row?.status === "visitor") return { ok: false, error: "Please wait a minute before sending another message." }
    if (row?.status === "busy") {
      log.warn("sendEnquiry", "global enquiry limit reached", { limit: MAX_SENT })
      return { ok: false, error: BUSY }
    }
    const id = row?.attempt_id
    if (id == null) return none
    return { ok: true, release: async () => void (await db.rpc("enquiry_release", { p_attempt_id: id })) }
  } catch (err) {
    log.warn("sendEnquiry", "shared rate limit unavailable, using in-memory limits only", undefined, err)
    return none
  }
}

/** Allows at most `max` calls per `windowMs` for a key, and prunes stale keys so the map cannot grow without bound. */
function allow(bucket: Map<string, number[]>, key: string, max: number, windowMs: number) {
  const now = Date.now()
  if (bucket.size > 5_000) for (const [k, times] of bucket) if (now - (times.at(-1) ?? 0) >= windowMs) bucket.delete(k)
  const recent = (bucket.get(key) ?? []).filter((t) => now - t < windowMs)
  const ok = recent.length < max
  if (ok) recent.push(now)
  bucket.set(key, recent)
  return ok
}

/** Email a landing page enquiry through Resend. Public: anyone can call it, so nothing from the browser is trusted. */
export async function sendEnquiry(input: Record<Field | "website", string>): Promise<EnquiryResult> {
  const values = Object.fromEntries(FIELDS.map((k) => [k, String(input?.[k] ?? "").trim()])) as Record<Field, string>
  if (input?.website) return { ok: true } // a bot filled the hidden field: pretend it worked

  for (const k of FIELDS) {
    const error = RULES[k](values[k]) || (values[k].length > MAX[k] ? "This is too long." : "")
    if (error) return { ok: false, error, field: k }
  }
  if (!TOPICS.includes(values.topic)) return { ok: false, error: "Please choose one of the options.", field: "topic" }

  const ip = await clientIp()
  if (!allow(attempts, ip, MAX_ATTEMPTS, WAIT_MS)) return { ok: false, error: "Please wait a minute before trying again." }
  if (!(await acceptsMail(emailDomain(values.email)))) return { ok: false, error: NO_MAIL, field: "email" }

  const key = process.env.RESEND_API_KEY
  if (!key) {
    log.error("sendEnquiry", "RESEND_API_KEY is not set")
    return { ok: false, error: FAILED }
  }

  const now = Date.now()
  for (const [k, at] of lastSent) if (now - at >= WAIT_MS) lastSent.delete(k)
  if (lastSent.has(ip)) return { ok: false, error: "Please wait a minute before sending another message." }
  while (now - (sentTimes[0] ?? now) >= SENT_WINDOW_MS) sentTimes.shift()
  if (sentTimes.length >= MAX_SENT) {
    log.warn("sendEnquiry", "global enquiry limit reached", { limit: MAX_SENT })
    return { ok: false, error: BUSY }
  }
  lastSent.set(ip, now)
  sentTimes.push(now)
  const slot = await reserveSlot(ip)
  if (!slot.ok) {
    lastSent.delete(ip)
    sentTimes.splice(sentTimes.lastIndexOf(now), 1)
    return { ok: false, error: slot.error }
  }

  const name = values.name.replace(/\s+/g, " ")
  try {
    const html = await render(createElement(EnquiryEmail, { ...values, name }))
    const res = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM_EMAIL || "Total Vastu <no-reply@totalvastu.com>",
        to: process.env.CONTACT_TO_EMAIL || "contact@totalvastu.com",
        reply_to: values.email,
        subject: `New enquiry from ${name} | Total Vastu`,
        html,
        text: toPlainText(html),
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (res.ok) return { ok: true }
    log.error("sendEnquiry", "Resend rejected the email", { status: res.status }, await res.text())
  } catch (err) {
    log.error("sendEnquiry", "Resend request failed", undefined, err)
  }
  lastSent.delete(ip) // a failed send must not block the retry
  await slot.release().catch(() => {})
  sentTimes.splice(sentTimes.lastIndexOf(now), 1)
  return { ok: false, error: FAILED }
}
