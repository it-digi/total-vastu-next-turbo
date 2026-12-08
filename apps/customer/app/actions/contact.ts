"use server"

import { headers } from "next/headers"
import { createElement } from "react"
import { render, toPlainText } from "react-email"
import { FIELDS, RULES, TOPICS, type Field } from "../../components/landing/home/contact-rules"
import { EnquiryEmail } from "../../emails/enquiry"
import { log } from "../../lib/logger"

export type EnquiryResult = { ok: true } | { ok: false; error: string }

const FAILED = "Sorry, we could not send your message. Please try again or call us."
const MAX: Record<Field, number> = { name: 60, phone: 10, email: 100, topic: 40, message: 1000 }
const WAIT_MS = 60_000

// shortcut: one message per IP per minute, kept in this server's memory; use a shared store or a captcha if spam gets through.
const lastSent = new Map<string, number>()

/** Email a landing page enquiry through Resend. Public: anyone can call it, so nothing from the browser is trusted. */
export async function sendEnquiry(input: Record<Field | "website", string>): Promise<EnquiryResult> {
  const values = Object.fromEntries(FIELDS.map((k) => [k, String(input?.[k] ?? "").trim()])) as Record<Field, string>
  if (input?.website) return { ok: true } // a bot filled the hidden field: pretend it worked

  const invalid = FIELDS.some((k) => RULES[k](values[k]) || values[k].length > MAX[k])
  if (invalid || !TOPICS.includes(values.topic)) return { ok: false, error: "Please check your details and try again." }

  const key = process.env.RESEND_API_KEY
  if (!key) {
    log.error("sendEnquiry", "RESEND_API_KEY is not set")
    return { ok: false, error: FAILED }
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  const now = Date.now()
  for (const [k, at] of lastSent) if (now - at >= WAIT_MS) lastSent.delete(k)
  if (lastSent.has(ip)) return { ok: false, error: "Please wait a minute before sending another message." }
  lastSent.set(ip, now)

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
  return { ok: false, error: FAILED }
}
