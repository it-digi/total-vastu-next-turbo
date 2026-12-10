"use server"

import { redirect } from "next/navigation"
import { APP_ENV, devLoginEnabled, stubServices } from "../../lib/app-env"
import { toE164 } from "../../lib/auth/phone"
import { devSignIn } from "../../lib/auth/dev-auth"
import { isRegisteredStaff } from "../../lib/auth/registered"
import { log } from "../../lib/logger"
import { createClient } from "../../lib/supabase/server"

export type OtpResult = { ok: true } | { ok: false; error: "invalid_phone" | "not_registered" | "rate_limited" | "send_failed" | "bad_code" }

/** Send the login code. With stubbed services (development / staging) nothing is sent: use DEV_OTP. */
export async function requestOtp(phone: string): Promise<OtpResult> {
  const e164 = toE164(phone)
  if (!e164) return { ok: false, error: "invalid_phone" }
  if (!(await isRegisteredStaff(e164))) return { ok: false, error: "not_registered" }
  if (stubServices) {
    if (!devLoginEnabled) log.error("requestOtp", "dev login is off: set DEV_OTP", { appEnv: APP_ENV })
    return devLoginEnabled ? { ok: true } : { ok: false, error: "send_failed" }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithOtp({ phone: e164, options: { shouldCreateUser: false } })
  if (error) {
    log.error("requestOtp", "signInWithOtp failed", { appEnv: APP_ENV }, error)
    return { ok: false, error: error.status === 429 ? "rate_limited" : "send_failed" }
  }
  return { ok: true }
}

/** Check the code and start a session (cookies are set here, on the server). */
export async function verifyOtp(phone: string, code: string): Promise<OtpResult> {
  const e164 = toE164(phone)
  if (!e164 || !/^\d{6}$/.test(code)) return { ok: false, error: "bad_code" }

  if (stubServices) {
    if (!(await isRegisteredStaff(e164))) return { ok: false, error: "bad_code" }
    const { ok } = await devSignIn(e164, code)
    return ok ? { ok: true } : { ok: false, error: "bad_code" }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ phone: e164, token: code, type: "sms" })
  if (error) log.warn("verifyOtp", "verifyOtp rejected", undefined, error)
  return error ? { ok: false, error: "bad_code" } : { ok: true }
}

export async function signOut() {
  const supabase = await createClient()
  // Local scope: end this browser's session only. The default (global) revokes the user's refresh tokens on every device.
  await supabase.auth.signOut({ scope: "local" })
  redirect("/sign-in")
}
