"use server"

import { revalidatePath } from "next/cache"
import { requireConsultant } from "../../../lib/auth/consultant"
import { log } from "../../../lib/logger"
import { createClient } from "../../../lib/supabase/server"
import { DAY_MS, dayStart, isDate, isTime, slotStart, weekdayOf } from "../../../lib/queries/schedule"

export type ScheduleState = { error?: string; ok?: boolean }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const done = (): ScheduleState => {
  revalidatePath("/schedule")
  return { ok: true }
}

/** Switch one weekly time slot off (block that date's slot) or back on (remove the block). */
export async function toggleSlot(formData: FormData): Promise<void> {
  const date = formData.get("date")
  const time = formData.get("time")
  const enable = formData.get("enable") === "1"
  if (!isDate(date) || !isTime(time)) return
  const me = await requireConsultant("/schedule")
  const supabase = await createClient()
  const start = slotStart(date, time)

  if (enable) {
    const { error } = await supabase
      .from("busy_slots")
      .delete()
      .eq("consultant_id", me.consultantId)
      .is("booking_id", null)
      .eq("starts_at", start.toISOString())
    if (error) log.error("toggleSlot", "unblock failed", { consultantId: me.consultantId }, error)
  } else {
    const end = new Date(start.getTime() + me.durationMins * 60_000)
    const { error } = await supabase
      .from("busy_slots")
      .insert({ consultant_id: me.consultantId, starts_at: start.toISOString(), ends_at: end.toISOString(), reason: "Unavailable" })
    if (error) log.warn("toggleSlot", "block rejected", { consultantId: me.consultantId }, error)
  }
  revalidatePath("/schedule")
}

/** New weekly slot: repeats on every same weekday as the selected date. */
export async function addTimeSlot(_p: ScheduleState, formData: FormData): Promise<ScheduleState> {
  const date = formData.get("date")
  const time = formData.get("time")
  if (!isDate(date) || !isTime(time)) return { error: "Pick a valid time." }
  const me = await requireConsultant("/schedule")
  const { error } = await (await createClient())
    .from("consultant_availability")
    .insert({ consultant_id: me.consultantId, weekday: weekdayOf(date), start_time: time })
  if (error) {
    if (error.code === "23505") return { error: "That time slot already exists." }
    log.error("addTimeSlot", "insert failed", { consultantId: me.consultantId }, error)
    return { error: "Couldn't add the time slot." }
  }
  return done()
}

export async function removeTimeSlot(formData: FormData): Promise<void> {
  const date = formData.get("date")
  const time = formData.get("time")
  if (!isDate(date) || !isTime(time)) return
  const me = await requireConsultant("/schedule")
  const { error } = await (await createClient())
    .from("consultant_availability")
    .delete()
    .eq("consultant_id", me.consultantId)
    .eq("weekday", weekdayOf(date))
    .eq("start_time", time)
  if (error) log.error("removeTimeSlot", "delete failed", { consultantId: me.consultantId }, error)
  revalidatePath("/schedule")
}

/** Block a whole day. Single-slot blocks inside it are replaced; a day with a booking cannot be blocked. */
export async function addBlockedDate(_p: ScheduleState, formData: FormData): Promise<ScheduleState> {
  const date = formData.get("date")
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 120) || "Not available"
  if (!isDate(date)) return { error: "Pick a valid date." }
  const me = await requireConsultant("/schedule")
  if (dayStart(date).getTime() < Date.now() - DAY_MS) return { error: "That date has already passed." }
  const supabase = await createClient()
  const start = dayStart(date)
  const end = new Date(start.getTime() + DAY_MS)

  const { count } = await supabase
    .from("busy_slots")
    .select("id", { count: "exact", head: true })
    .eq("consultant_id", me.consultantId)
    .not("booking_id", "is", null)
    .lt("starts_at", end.toISOString())
    .gt("ends_at", start.toISOString())
  if (count) return { error: "You have a booked session that day. Ask the client to reschedule first." }

  await supabase
    .from("busy_slots")
    .delete()
    .eq("consultant_id", me.consultantId)
    .is("booking_id", null)
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString())
  const { error } = await supabase
    .from("busy_slots")
    .insert({ consultant_id: me.consultantId, starts_at: start.toISOString(), ends_at: end.toISOString(), reason })
  if (error) {
    log.error("addBlockedDate", "insert failed", { consultantId: me.consultantId }, error)
    return { error: "Couldn't block that date." }
  }
  return done()
}

export async function removeBlockedDate(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "")
  if (!UUID.test(id)) return
  const me = await requireConsultant("/schedule")
  const { error } = await (await createClient()).from("busy_slots").delete().eq("id", id).eq("consultant_id", me.consultantId).is("booking_id", null)
  if (error) log.error("removeBlockedDate", "delete failed", { consultantId: me.consultantId }, error)
  revalidatePath("/schedule")
}
