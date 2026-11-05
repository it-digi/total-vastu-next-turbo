import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "../supabase/server"
import { signInUrl } from "./redirect"

/** Signed-in user id from the verified JWT, or null. */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  return data?.claims?.sub ?? null
})

/** For protected pages/actions: proxy.ts already redirects, this is the defence-in-depth check. */
export async function requireUserId(returnTo: string): Promise<string> {
  const id = await getUserId()
  if (!id) redirect(signInUrl(returnTo))
  return id
}
