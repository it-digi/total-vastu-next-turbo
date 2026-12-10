import "server-only"
import { randomUUID } from "node:crypto"
import { DEV_OTP, devLoginEnabled } from "../app-env"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"
import { createClient } from "../supabase/server"

/**
 * Login for development and staging. No SMS is sent; any valid number signs in with DEV_OTP. The
 * user is created on first use, then a throw-away password is set so a normal Supabase session
 * (cookies, RLS, realtime) is issued exactly like a real OTP login. Unreachable in production.
 *
 * The password sign-in goes through a synthetic email identity, so it works on a hosted Supabase
 * project even when the Phone provider has no SMS gateway configured.
 */
export async function devSignIn(e164: string, code: string): Promise<{ ok: boolean }> {
  if (!devLoginEnabled || code !== DEV_OTP) return { ok: false }

  const admin = createAdminClient()
  const digits = e164.replace(/\D/g, "") // auth stores phones without "+"
  const email = `${digits}@dev-login.invalid`
  const password = randomUUID()

  const { data: profile, error: lookupError } = await admin.from("profiles").select("id").eq("phone", digits).maybeSingle()
  if (lookupError) {
    // Without this a missing schema looks like "new user" and createUser fails with email_exists.
    log.error("devSignIn", "profile lookup failed (migrations applied?)", undefined, lookupError)
    return { ok: false }
  }
  if (profile) {
    const { error } = await admin.auth.admin.updateUserById(profile.id, {
      password,
      email,
      email_confirm: true,
      phone_confirm: true,
    })
    if (error) {
      log.error("devSignIn", "updateUserById failed", undefined, error)
      return { ok: false }
    }
  } else {
    const { error } = await admin.auth.admin.createUser({
      phone: digits,
      phone_confirm: true,
      email,
      email_confirm: true,
      password,
    })
    if (error) {
      log.error("devSignIn", "createUser failed", undefined, error)
      return { ok: false }
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) log.error("devSignIn", "signInWithPassword failed", undefined, error)
  return { ok: !error }
}
