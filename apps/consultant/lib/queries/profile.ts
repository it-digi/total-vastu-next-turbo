import "server-only"
import type { Me } from "../auth/consultant"
import { log } from "../logger"
import { createClient } from "../supabase/server"

export type Profile = {
  name: string
  photoUrl: string | null
  about: string
  languages: string[]
  expertise: string[]
  highlights: string[]
  yearsExperience: number
  feePaise: number
  durationMins: number
  isListed: boolean
  isVerified: boolean
  rating: number
  reviewCount: number
  consultationsCount: number
}

export async function getProfile(me: Me): Promise<Profile | null> {
  const { data, error } = await (await createClient())
    .from("consultants")
    .select("name, photo_url, about, languages, expertise, highlights, years_experience, fee_paise, duration_mins, is_listed, is_verified, rating, review_count, consultations_count")
    .eq("id", me.consultantId)
    .maybeSingle()
  if (error) log.error("profile", "lookup failed", { consultantId: me.consultantId }, error)
  if (!data) return null
  return {
    name: data.name,
    photoUrl: data.photo_url,
    about: data.about,
    languages: data.languages,
    expertise: data.expertise,
    highlights: data.highlights,
    yearsExperience: data.years_experience,
    feePaise: data.fee_paise,
    durationMins: data.duration_mins,
    isListed: data.is_listed,
    isVerified: data.is_verified,
    rating: Number(data.rating ?? 0),
    reviewCount: data.review_count,
    consultationsCount: data.consultations_count,
  }
}
