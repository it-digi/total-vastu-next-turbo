"use server"

import { createHash, randomUUID } from "node:crypto"
import { headers } from "next/headers"
import { assertSealKey, seal } from "@repo/db/sealed"
import { ATTACHMENT_INFO, ATTACHMENT_PATH, ATTACHMENT_TYPES, ATTACHMENTS, FIELDS, RULES, attachmentError, isAttachment, type Attachment, type Field, type Values } from "../../components/consultant-form/rules"
import { formKeyOk } from "../../lib/consultant-form"
import { log } from "../../lib/logger"
import { createAdminClient } from "../../lib/supabase/admin"

export type ApplicationResult = { ok: true } | { ok: false; error: string; field?: Field | Attachment }
/** The uploaded files' storage paths, sent as photoPath, resumePath, panCardPath, aadhaarCardPath. */
type FilePaths = Partial<Record<`${Attachment}Path`, string>>

const FAILED = "Sorry, we could not save your details. Please try again in a few minutes."
const PER_VISITOR_PER_DAY = 3
const ALL_PER_HOUR = 40
const ATTEMPT_WINDOW_MS = 10 * 60_000
const MAX_ATTEMPTS = 10

const MAX_UPLOADS = 16 // photo, resume, PAN and Aadhaar cards, with room to change each a few times
const FILE_LINK_SECONDS = 30 * 24 * 3600 // the WhatsApp links to the uploaded files work for 30 days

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
export async function submitApplication(input: Partial<Record<Field | "website" | "key", string>> & FilePaths): Promise<ApplicationResult> {
  if (!formKeyOk(input?.key)) return { ok: false, error: "This form link is not valid. Please use the link Total Vastu sent you." }
  if (input?.website) return { ok: true } // a bot filled the hidden field: pretend it worked

  const values = Object.fromEntries(FIELDS.map((k) => [k, String(input?.[k] ?? "").trim()])) as Values
  values.name = values.name.normalize("NFC").replace(/\s+/g, " ")
  for (const k of FIELDS) {
    const error = RULES[k](values[k], values)
    if (error) return { ok: false, error, field: k }
  }
  // Each file must be one this form uploaded (its own path pattern); required ones must be there.
  const paths = {} as Record<Attachment, string | null>
  for (const kind of ATTACHMENTS) {
    const path = String(input?.[`${kind}Path`] ?? "")
    paths[kind] = ATTACHMENT_PATH[kind].test(path) ? path : null
    if (!paths[kind] && ATTACHMENT_INFO[kind].required) return { ok: false, error: ATTACHMENT_INFO[kind].missing, field: kind }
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
      photo_path: paths.photo,
      resume_path: paths.resume,
      pan_card_path: paths.panCard,
      aadhaar_card_path: paths.aadhaarCard,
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

export type FileUpload = { ok: true; path: string; token: string } | { ok: false; error: string }
export type FileLink = { ok: true; url: string } | { ok: false; error: string }

/**
 * Step 1 of attaching a file (photo, resume, PAN or Aadhaar card): a one-time signed upload slot in the private `order-files`
 * bucket, at consultant-applications/<random id>/<kind>.<ext>. The browser then uploads the file straight to storage
 * (no size limit on this server), and the bucket itself enforces the 10 MB limit and the PDF / image types.
 */
export async function startFileUpload(input: { kind?: string; type?: string; size?: number; key?: string }): Promise<FileUpload> {
  if (!formKeyOk(input?.key)) return { ok: false, error: LINK_INVALID }
  const kind = input?.kind
  if (!isAttachment(kind)) return { ok: false, error: UPLOAD_FAILED }
  const type = String(input?.type ?? "")
  const error = attachmentError(kind, { type, size: Number(input?.size) || 0 })
  if (error) return { ok: false, error }
  if (!allow(uploads, await clientIp(), MAX_UPLOADS)) return { ok: false, error: "Too many uploads. Please wait a few minutes and try again." }

  const path = `consultant-applications/${randomUUID()}/${kind}.${ATTACHMENT_TYPES[kind][type]}`
  const { data, error: storageError } = await createAdminClient().storage.from("order-files").createSignedUploadUrl(path)
  if (storageError || !data) {
    log.error("startFileUpload", "could not create an upload slot", { kind }, storageError)
    return { ok: false, error: UPLOAD_FAILED }
  }
  return { ok: true, path: data.path, token: data.token }
}

/**
 * Step 2: a private link to the uploaded file, for the WhatsApp message. Fails if nothing was uploaded there.
 * A photo opens in the browser; documents (resume, PAN and Aadhaar cards) download.
 */
export async function fileLink(input: { kind?: string; path?: string; key?: string }): Promise<FileLink> {
  if (!formKeyOk(input?.key)) return { ok: false, error: LINK_INVALID }
  const kind = input?.kind
  const path = String(input?.path ?? "")
  if (!isAttachment(kind) || !ATTACHMENT_PATH[kind as Attachment].test(path)) return { ok: false, error: UPLOAD_FAILED }
  const { data, error } = await createAdminClient()
    .storage.from("order-files")
    .createSignedUrl(path, FILE_LINK_SECONDS, kind === "photo" ? undefined : { download: true })
  if (error || !data) {
    log.error("fileLink", "could not sign the file link", { kind }, error)
    return { ok: false, error: UPLOAD_FAILED }
  }
  return { ok: true, url: data.signedUrl }
}
