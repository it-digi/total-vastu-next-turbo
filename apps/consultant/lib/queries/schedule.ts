import "server-only"
import type { Me } from "../auth/consultant"
import { log } from "../logger"
import { createClient } from "../supabase/server"

export const DAY_MS = 86_400_000
const IST = "+05:30" // the portal works in IST, like the customer booking flow

export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
/** Start of an IST calendar day as a UTC instant. */
export const dayStart = (date: string) => new Date(`${date}T00:00:00${IST}`)
export const slotStart = (date: string, time: string) => new Date(`${date}T${time}:00${IST}`)
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

export type SlotState = "available" | "blocked" | "booked" | "day_blocked"
export type DaySlot = { time: string; label: string; state: SlotState }
export type BlockedDate = { id: string; date: string; reason: string | null }

type Busy = { id: string; starts_at: string; ends_at: string; booking_id: string | null; reason: string | null }

const fmt12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number]
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}
const addMins = (hhmm: string, mins: number) => {
  const t = (Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) + mins) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`
}

export async function getSchedule(me: Me, date: string, durationMins: number) {
  const supabase = await createClient()
  const from = new Date(dayStart(date).getTime() - 62 * DAY_MS)
  const to = new Date(dayStart(date).getTime() + 93 * DAY_MS)
  const [tpl, busy] = await Promise.all([
    supabase.from("consultant_availability").select("weekday, start_time").eq("consultant_id", me.consultantId).eq("weekday", weekdayOf(date)).order("start_time"),
    supabase
      .from("busy_slots")
      .select("id, starts_at, ends_at, booking_id, reason")
      .eq("consultant_id", me.consultantId)
      .gte("ends_at", from.toISOString())
      .lte("starts_at", to.toISOString())
      .order("starts_at")
      .returns<Busy[]>(),
  ])
  if (tpl.error) log.error("schedule", "availability lookup failed", { consultantId: me.consultantId }, tpl.error)
  if (busy.error) log.error("schedule", "busy lookup failed", { consultantId: me.consultantId }, busy.error)

  const blocks = busy.data ?? []
  const wholeDays = blocks.filter((b) => !b.booking_id && Date.parse(b.ends_at) - Date.parse(b.starts_at) >= DAY_MS)
  const blockedDates: BlockedDate[] = wholeDays.map((b) => ({
    id: b.id,
    date: new Date(Date.parse(b.starts_at) + 5.5 * 3_600_000).toISOString().slice(0, 10),
    reason: b.reason,
  }))

  const slots: DaySlot[] = (tpl.data ?? []).map((t) => {
    const time = t.start_time.slice(0, 5)
    const s = slotStart(date, time).getTime()
    const e = s + durationMins * 60_000
    const hit = blocks.filter((b) => Date.parse(b.starts_at) < e && Date.parse(b.ends_at) > s)
    const state: SlotState = hit.some((b) => b.booking_id)
      ? "booked"
      : hit.some((b) => Date.parse(b.ends_at) - Date.parse(b.starts_at) >= DAY_MS)
        ? "day_blocked"
        : hit.length
          ? "blocked"
          : "available"
    return { time, label: `${fmt12(time)} - ${fmt12(addMins(time, durationMins))}`, state }
  })
  return { slots, blockedDates }
}
