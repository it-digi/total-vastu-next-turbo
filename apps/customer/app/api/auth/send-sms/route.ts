import { createHmac, timingSafeEqual } from "node:crypto"
import { APP_ENV, stubServices } from "../../../../lib/app-env"
import { toE164 } from "../../../../lib/auth/phone"
import { log } from "../../../../lib/logger"

/**
 * Supabase Auth "Send SMS" hook (production). Supabase generates and verifies the OTP; this only delivers it
 * through 2Factor, for all four apps. Public URL, so every request must carry Supabase's signature.
 */
export async function POST(request: Request) {
  // Real SMS only in production, even if a hook is pointed at another deployment.
  if (stubServices) {
    log.warn("send-sms", "refused outside production", { appEnv: APP_ENV })
    return failure(403, "SMS is disabled outside production")
  }

  const secret = process.env.SEND_SMS_HOOK_SECRET
  const apiKey = process.env.TWOFACTOR_API_KEY
  if (!secret || !apiKey) {
    log.error("send-sms", "SEND_SMS_HOOK_SECRET or TWOFACTOR_API_KEY is not set")
    return failure(500, "SMS is not configured")
  }

  const body = await request.text()
  if (!signedBySupabase(request.headers, body, secret)) {
    log.warn("send-sms", "rejected: bad signature")
    return failure(401, "Invalid signature")
  }

  let phone: string | null
  let otp: unknown
  try {
    const payload = JSON.parse(body)
    phone = toE164(String(payload.user?.phone ?? "")) // Indian mobiles only: blocks international SMS abuse
    otp = payload.sms?.otp
  } catch {
    return failure(400, "Invalid payload")
  }
  if (!phone || typeof otp !== "string" || !/^\d{6}$/.test(otp)) return failure(400, "Invalid phone or code")

  const template = process.env.TWOFACTOR_TEMPLATE
  const url = `https://2factor.in/API/V1/${apiKey}/SMS/${phone}/${otp}${template ? `/${encodeURIComponent(template)}` : ""}`
  try {
    // Supabase gives the whole hook 5 seconds.
    const res = await fetch(url, { method: "POST", signal: AbortSignal.timeout(4000), cache: "no-store" })
    const result = (await res.json()) as { Status?: string; Details?: string }
    if (!res.ok || result.Status !== "Success") {
      log.error("send-sms", "2Factor rejected the message", { status: res.status, details: result.Details })
      return failure(502, "Could not send the code")
    }
  } catch (e) {
    // Only the error name: the message can contain the URL, which holds the API key, phone and code.
    log.error("send-sms", "2Factor call failed", { error: e instanceof Error ? e.name : "unknown" })
    return failure(502, "Could not send the code")
  }
  return Response.json({})
}

function failure(status: number, message: string) {
  return Response.json({ error: { http_code: status, message } }, { status })
}

/** Standard Webhooks: HMAC-SHA256 of "id.timestamp.body", keyed with the base64 part of "v1,whsec_...". */
function signedBySupabase(headers: Headers, body: string, secret: string) {
  const id = headers.get("webhook-id")
  const timestamp = headers.get("webhook-timestamp")
  const signatures = headers.get("webhook-signature")
  if (!id || !timestamp || !signatures) return false
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= 300)) return false // replay window

  const key = Buffer.from(secret.replace(/^v1,whsec_/, ""), "base64")
  const expected = Buffer.from(createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64"))
  return signatures.split(" ").some((s) => {
    const given = Buffer.from(s.replace(/^v1,/, ""))
    return given.length === expected.length && timingSafeEqual(given, expected)
  })
}
