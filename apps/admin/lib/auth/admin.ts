import "server-only"
import { redirect } from "next/navigation"
import { createClient } from "../supabase/server"
import { signInUrl } from "./redirect"
import { maskPhone } from "./phone"

export type Me = { id: string; phoneLabel: string }

/**
 * The signed-in admin. proxy.ts only checks for a session; this is where the role is enforced: a signed-in
 * user without the `admin` role is sent to /no-access. Every admin RPC and RLS policy re-checks is_admin().
 */
export async function requireAdmin(next = "/"): Promise<Me> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect(signInUrl(next))
  const { data: ok } = await supabase.rpc("has_role", { r: "admin" })
  if (!ok) redirect("/no-access")
  return { id: data.user.id, phoneLabel: data.user.phone ? maskPhone(`+${data.user.phone}`) : "Signed in" }
}

/** For /no-access: is the user in fact an admin (then bounce them home)? */
export async function isAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.rpc("has_role", { r: "admin" })
  return Boolean(data)
}
