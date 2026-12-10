"use server"

import { redirect } from "next/navigation"
import type { Database } from "@repo/db/types"
import { requireConsultant } from "../../../lib/auth/consultant"
import { log } from "../../../lib/logger"
import { createClient } from "../../../lib/supabase/server"

type Patch = Database["public"]["Tables"]["consultants"]["Update"]
const SECTIONS = ["basic", "expertise", "visibility"] as const

/** "English, Hindi" -> ["English", "Hindi"]: trimmed, de-duplicated, at most 12 items of 40 characters. */
function list(raw: FormDataEntryValue | null): string[] | null {
  const items = [...new Set(String(raw ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean))]
  return items.length <= 12 && items.every((s) => s.length <= 40) ? items : null
}

/**
 * Save one profile section. Only the columns RLS/grants allow a consultant to change are written
 * (fee, rating and verification are set by admins).
 */
export async function saveProfile(formData: FormData): Promise<void> {
  const section = SECTIONS.find((s) => s === formData.get("section")) ?? "basic"
  const back = (q: string) => redirect(`/profile?section=${section}&${q}`)
  const me = await requireConsultant("/profile")

  const patch: Patch = {}
  if (section === "basic") {
    const about = String(formData.get("about") ?? "").trim()
    const languages = list(formData.get("languages"))
    const expertise = list(formData.get("expertise"))
    if (about.length > 1000) back("error=Bio%20can%20be%20up%20to%201000%20characters.")
    if (!languages || !expertise) back("error=Use%20up%20to%2012%20items%20of%20at%20most%2040%20characters%2C%20separated%20by%20commas.")
    Object.assign(patch, { about, languages, expertise })
  } else if (section === "expertise") {
    const years = Number(formData.get("years"))
    const highlights = list(formData.get("highlights"))
    if (!Number.isInteger(years) || years < 0 || years > 70) back("error=Enter%20your%20years%20of%20experience%20(0%20to%2070).")
    if (!highlights) back("error=Use%20up%20to%2012%20highlights%20of%20at%20most%2040%20characters%2C%20separated%20by%20commas.")
    Object.assign(patch, { years_experience: years, highlights })
  } else {
    patch.is_listed = formData.get("listed") === "1"
  }

  const { error } = await (await createClient()).from("consultants").update(patch).eq("id", me.consultantId)
  if (error) {
    log.error("saveProfile", "update failed", { consultantId: me.consultantId, section }, error)
    back("error=Couldn%27t%20save%20your%20changes.")
  }
  back("saved=1")
}
