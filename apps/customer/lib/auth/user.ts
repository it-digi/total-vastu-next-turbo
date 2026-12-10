import "server-only"
import { cache } from "react"
import { headers } from "next/headers"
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

/**
 * For server actions, which proxy.ts never redirects: no session means sign in, then come back to the
 * page that made the call. Throws (redirect), so keep it outside try blocks.
 */
export async function requireSession(): Promise<string> {
  const id = await getUserId()
  if (id) return id
  const from = URL.parse((await headers()).get("referer") ?? "")
  redirect(signInUrl(from ? from.pathname + from.search : "/reports"))
}
