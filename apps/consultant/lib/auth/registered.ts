import "server-only"
import { createAdminClient } from "../supabase/admin"

/** Staff apps only let existing staff sign in: no code is sent, and no account is created, for any other number. */
export async function isRegisteredStaff(e164: string): Promise<boolean> {
  const digits = e164.replace(/\D/g, "") // auth stores phones without "+"
  const { data: p } = await createAdminClient().from("profiles").select("id").eq("phone", digits).maybeSingle()
  if (!p) return false
  const { data: c } = await createAdminClient().from("consultants").select("id").eq("profile_id", p.id).eq("is_active", true).maybeSingle()
  return Boolean(c)
}
