import "server-only"
import { cache } from "react"
import type { Tables } from "@repo/db"
import { compactCount, type Consultant } from "../data"
import { createClient } from "../supabase/server"

const toConsultant = (r: Tables<"consultants">): Consultant => ({
  id: r.slug,
  uuid: r.id,
  name: r.name,
  rating: Number(r.rating),
  reviews: r.review_count,
  highlights: r.highlights,
  categories: r.categories.map((c) => (c.charAt(0).toUpperCase() + c.slice(1)) as Consultant["categories"][number]),
  tags: r.tags,
  expertise: r.expertise,
  about: r.about,
  yearsExperience: `${r.years_experience}+`,
  consultations: compactCount(r.consultations_count),
  fee: r.fee_paise / 100,
  durationMins: r.duration_mins,
  timezone: r.timezone,
  photo: r.photo_url ?? undefined,
  listPhoto: r.list_photo_url ?? undefined,
})

export const listConsultants = cache(async (): Promise<Consultant[]> => {
  const supabase = await createClient()
  const { data, error } = await supabase.from("consultants").select("*").eq("is_active", true).order("rating", { ascending: false })
  if (error) throw error
  return (data ?? []).map(toConsultant)
})

export const getConsultant = cache(async (slug: string): Promise<Consultant | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.from("consultants").select("*").eq("slug", slug).eq("is_active", true).maybeSingle()
  if (error) throw error
  return data ? toConsultant(data) : null
})
