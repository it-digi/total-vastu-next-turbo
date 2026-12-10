import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "../supabase/server"
import { signInUrl } from "./redirect"

export type Me = {
  userId: string
  consultantId: string
  name: string
  photoUrl: string | null
  rating: number
  reviewCount: number
  durationMins: number
}

/**
 * The signed-in consultant, or null when the user is signed in but has no consultant profile
 * (an ordinary customer, or a staff account that was never linked). Reads through RLS: a user can
 * only ever see their own `consultants` row here.
 */
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims?.sub
  if (!userId) return null
  const { data } = await supabase
    .from("consultants")
    .select("id, name, photo_url, rating, review_count, duration_mins, is_active")
    .eq("profile_id", userId)
    .maybeSingle()
  if (!data || !data.is_active) return null
  return {
    userId,
    consultantId: data.id,
    name: data.name,
    photoUrl: data.photo_url,
    rating: Number(data.rating),
    reviewCount: data.review_count,
    durationMins: data.duration_mins,
  }
})

/** For portal pages and actions: signed in AND linked to an active consultant profile. */
export async function requireConsultant(returnTo: string): Promise<Me> {
  const me = await getMe()
  if (me) return me
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  redirect(data?.claims?.sub ? "/no-access" : signInUrl(returnTo))
}
