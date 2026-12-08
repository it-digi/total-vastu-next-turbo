"use server"

import { redirect } from "next/navigation"
import { log } from "../../lib/logger"
import { createClient } from "../../lib/supabase/server"

export type SignInResult = { ok: true } | { ok: false; error: "invalid" | "rate_limited" }

/** Email + password (cookies are set here, on the server). Who may use the app is decided by `requireGenerator`. */
export async function signIn(email: string, password: string): Promise<SignInResult> {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email: String(email).trim(), password: String(password) })
  if (!error) return { ok: true }
  log.warn("signIn", "signInWithPassword rejected", undefined, error)
  return { ok: false, error: error.status === 429 ? "rate_limited" : "invalid" }
}

export async function signOut() {
  const supabase = await createClient()
  // Local scope: end this browser's session only. The default (global) revokes the user's refresh tokens on every device.
  await supabase.auth.signOut({ scope: "local" })
  redirect("/sign-in")
}
