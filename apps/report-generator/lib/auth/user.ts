import "server-only"
import { redirect } from "next/navigation"
import { createClient } from "../supabase/server"
import { signInUrl } from "./redirect"

export type Me = { id: string; phoneLabel: string }

/**
 * The signed-in report generator. proxy.ts only checks for a session; this is where the role is enforced:
 * a signed-in user without the `report_generator` role is sent to /no-access. (Admins are not let in:
 * give them the role if they should generate reports.)
 */
export async function requireGenerator(next = "/"): Promise<Me> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect(signInUrl(next))
  const { data: ok } = await supabase.rpc("has_role", { r: "report_generator" })
  if (!ok) redirect("/no-access")
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", data.user.id).maybeSingle()
  return { id: data.user.id, phoneLabel: profile?.full_name ?? data.user.email ?? "Signed in" }
}

/** For /no-access: is the user in fact a generator (then bounce them home)? */
export async function isGenerator(): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.rpc("has_role", { r: "report_generator" })
  return Boolean(data)
}
