"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { holdSlot } from "../../app/consultants/actions"
import { toIso } from "../../lib/booking"
import type { Consultant } from "../../lib/data"
import { fmtTime } from "../../lib/format"
import { createClient } from "../../lib/supabase/client"
import { authorizeRealtime } from "../../lib/supabase/realtime"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export function Schedule({ consultant }: { consultant: Consultant }) {
  const router = useRouter()
  const today = useMemo(() => {
    const t = new Date()
    return new Date(t.getFullYear(), t.getMonth(), t.getDate())
  }, [])
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() })
  const [date, setDate] = useState<string | null>(null)
  // Slots fetched for one day; `refresh` re-runs the fetch (after a hold attempt or a realtime change).
  const [fetched, setFetched] = useState<{ day: string; slots: string[] } | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [slot, setSlot] = useState<string | null>(null)
  const [booking, setBooking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const slots = fetched && fetched.day === date ? fetched.slots : []
  const loadingSlots = date !== null && fetched?.day !== date

  useEffect(() => {
    if (!date) return
    let cancelled = false
    void (async () => {
      const { data, error } = await createClient().rpc("available_slots", { p_consultant: consultant.uuid, p_date: date })
      if (cancelled) return
      if (error) {
        setError("Couldn't load available times. Please try again.")
        setFetched({ day: date, slots: [] })
        return
      }
      const next = (data ?? []).map((r) => r.slot_start)
      setFetched({ day: date, slots: next })
      setSlot((current) => (current && next.some((s) => new Date(s).getTime() === new Date(current).getTime()) ? current : null))
    })()
    return () => {
      cancelled = true
    }
  }, [consultant.uuid, date, refresh])

  // Someone else books or releases a slot -> refresh availability live.
  useEffect(() => {
    if (!date) return
    const supabase = createClient()
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | undefined
    void authorizeRealtime(supabase).then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`busy:${consultant.uuid}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "busy_slots", filter: `consultant_id=eq.${consultant.uuid}` },
          () => setRefresh((n) => n + 1),
        )
        .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [consultant.uuid, date])

  const firstWeekday = new Date(cursor.y, cursor.m, 1).getDay()
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate()
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  })
  const atCurrentMonth = cursor.y === today.getFullYear() && cursor.m === today.getMonth()

  function shift(delta: number) {
    const d = new Date(cursor.y, cursor.m + delta, 1)
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
  }

  async function onContinue() {
    if (!slot || booking) return
    setBooking(true)
    setError(null)
    const res = await holdSlot({ consultantId: consultant.uuid, startsAt: new Date(slot).toISOString() })
    if (res.bookingId) {
      router.push(`/consultants/${consultant.id}/review?booking=${res.bookingId}`)
      return
    }
    setError(res.error ?? "Couldn't hold that slot.")
    setBooking(false)
    setRefresh((n) => n + 1)
  }

  return (
    <div className="mx-auto w-full max-w-[736px]">
      <Link
        href={`/consultants/${consultant.id}`}
        className="-my-3 inline-flex min-h-11 items-center gap-2 text-sm text-slate-600"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>

      <section className="mt-4 rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-8">
        <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.6px] text-slate-900">Select Date &amp; Time</h1>
        <p className="mt-1 text-sm text-slate-500">Choose a convenient slot for your consultation (IST).</p>

        <div className="mt-8 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            {monthLabel} <ChevronDown className="size-4 text-slate-500" aria-hidden />
          </p>
          <div className="flex gap-4 text-slate-500">
            <button
              type="button"
              aria-label="Previous month"
              disabled={atCurrentMonth}
              onClick={() => shift(-1)}
              className="disabled:opacity-30"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" aria-label="Next month" onClick={() => shift(1)} className="text-slate-900">
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-7 gap-y-2 text-center">
          {WEEKDAYS.map((d) => (
            <span key={d} className="pb-2 text-xs text-slate-400">
              {d}
            </span>
          ))}
          {cells.map((day, i) => {
            if (day === null) return <span key={`b${i}`} />
            const iso = toIso(cursor.y, cursor.m, day)
            const past = new Date(cursor.y, cursor.m, day) < today
            const selected = date === iso
            return (
              <button
                key={iso}
                type="button"
                disabled={past}
                aria-pressed={selected}
                onClick={() => {
                  setDate(iso)
                  setSlot(null)
                  setError(null)
                }}
                className={`mx-auto h-9 w-[96px] max-w-full rounded-lg text-sm ${
                  selected ? "bg-orange-600 font-semibold text-white" : "text-slate-700"
                } ${past ? "opacity-30" : selected ? "" : "hover:bg-orange-50"}`}
              >
                {day}
              </button>
            )
          })}
        </div>

        <div className="mt-6 border-t border-[#f1ece6] pt-6">
          {!date ? (
            <p className="text-center text-sm text-slate-500">Select a date to see available times.</p>
          ) : loadingSlots && slots.length === 0 ? (
            <p className="text-center text-sm text-slate-500">Loading available times…</p>
          ) : slots.length === 0 ? (
            <p className="text-center text-sm text-slate-500">No slots available on this day. Try another date.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {slots.map((s) => {
                const label = fmtTime(s).replace(/^(\d):/, "0$1:") // design shows "02:00 PM"
                const picked = slot === s
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => setSlot(s)}
                    className={`h-[42px] rounded-lg border text-sm ${
                      picked
                        ? "border-orange-600 bg-orange-600 font-semibold text-white shadow-md"
                        : "border-[#e7e5e4] bg-white text-slate-700 hover:border-orange-300"
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 text-center text-sm text-red-600">
            {error}
          </p>
        )}

        <UIButton
          type="button"
          disabled={!slot || booking}
          onClick={onContinue}
          className="mt-6 h-[52px] w-full rounded-xl bg-orange-600 text-base font-semibold text-white hover:bg-orange-600/90 disabled:bg-[#828189] disabled:opacity-100"
        >
          {booking ? "Holding your slot…" : "Continue"}
        </UIButton>
      </section>
    </div>
  )
}
