import Link from "next/link"
import { Ban, ChevronLeft, ChevronRight, X } from "lucide-react"
import { AddBlockedDateForm, AddTimeSlotForm } from "../../../components/portal/schedule-forms"
import { requireConsultant } from "../../../lib/auth/consultant"
import { dayKey } from "../../../lib/format"
import { getSchedule, isDate } from "../../../lib/queries/schedule"
import { removeBlockedDate, removeTimeSlot, toggleSlot } from "./actions"

export const dynamic = "force-dynamic"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const card = "rounded-2xl border border-[#ebe5df] bg-white p-6"
const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await requireConsultant("/schedule")
  const q = (await searchParams).date
  const today = dayKey(new Date())
  const date = isDate(q) ? q : today
  const [y, m] = date.split("-").map(Number) as [number, number]
  const first = new Date(Date.UTC(y, m - 1, 1))
  const cells = [...Array(first.getUTCDay()).fill(null), ...Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => i + 1)]
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10)
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
  const { slots, blockedDates } = await getSchedule(me, date, me.durationMins)
  const blocked = new Set(blockedDates.map((b) => b.date))
  const title = first.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })

  return (
    <>
      <h1 className="text-[32px] font-bold leading-10 tracking-tight">Schedule &amp; Availability</h1>
      <p className="mt-1 text-[15px] text-slate-500">Set your available time slots for consultations. Changes save instantly.</p>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <section className={card}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{title}</h2>
            <div className="flex gap-3 text-slate-500">
              <Link href={`/schedule?date=${prev}`} aria-label="Previous month"><ChevronLeft className="size-5" /></Link>
              <Link href={`/schedule?date=${next}`} aria-label="Next month"><ChevronRight className="size-5" /></Link>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-y-2 text-center text-sm">
            {WEEKDAYS.map((d) => (
              <span key={d} className="pb-2 text-xs text-slate-400">{d}</span>
            ))}
            {cells.map((d, i) => {
              if (d === null) return <span key={`b${i}`} />
              const key = ymd(y, m - 1, d)
              const sel = key === date
              return (
                <Link
                  key={key}
                  href={`/schedule?date=${key}`}
                  aria-current={sel ? "date" : undefined}
                  className={`mx-auto flex size-10 items-center justify-center rounded-xl ${sel ? "bg-orange-600 font-semibold text-white" : blocked.has(key) ? "bg-red-50 text-red-500" : key < today ? "text-slate-300" : "text-slate-700 hover:bg-orange-50"}`}
                >
                  {d}
                </Link>
              )
            })}
          </div>
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold">Available Time Slots</h2>
          <p className="mt-1 text-xs text-slate-500">{new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</p>
          {slots.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No slots on this weekday yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#ebe5df]">
              {slots.map((s) => {
                const on = s.state === "available"
                const locked = s.state === "booked" || s.state === "day_blocked"
                return (
                  <li key={s.time} className="flex items-center gap-3 py-3.5">
                    <span className={`flex-1 text-sm ${on ? "" : "text-slate-400"}`}>
                      {s.label}
                      {s.state === "booked" && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">Booked</span>}
                      {s.state === "day_blocked" && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-500">Day blocked</span>}
                    </span>
                    <form action={removeTimeSlot}>
                      <input type="hidden" name="date" value={date} />
                      <input type="hidden" name="time" value={s.time} />
                      <button type="submit" aria-label={`Remove ${s.label} from every ${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]}`} title="Remove this slot from the weekly schedule" className="text-slate-300 hover:text-red-500">
                        <X className="size-4" aria-hidden />
                      </button>
                    </form>
                    <form action={toggleSlot}>
                      <input type="hidden" name="date" value={date} />
                      <input type="hidden" name="time" value={s.time} />
                      <input type="hidden" name="enable" value={on ? "0" : "1"} />
                      <button
                        type="submit"
                        role="switch"
                        aria-checked={on}
                        aria-label={`${s.label} ${on ? "available" : "unavailable"}`}
                        disabled={locked}
                        className={`relative h-6 w-11 rounded-full transition ${on ? "bg-orange-600" : "bg-slate-300"} disabled:opacity-40`}
                      >
                        <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
                      </button>
                    </form>
                  </li>
                )
              })}
            </ul>
          )}
          <AddTimeSlotForm date={date} />
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold">Blocked Dates</h2>
          {blockedDates.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">No blocked dates.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#ebe5df]">
              {blockedDates.map((b) => (
                <li key={b.id} className="flex items-center gap-3 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Ban className="size-4" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{new Date(`${b.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</p>
                    <p className="truncate text-xs text-slate-500">{b.reason}</p>
                  </div>
                  <form action={removeBlockedDate}>
                    <input type="hidden" name="id" value={b.id} />
                    <button type="submit" aria-label="Unblock this date" className="text-slate-300 hover:text-red-500"><X className="size-4" aria-hidden /></button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <AddBlockedDateForm date={date} />
        </section>
      </div>
    </>
  )
}
