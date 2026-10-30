"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { SLOTS, toIso } from "../../lib/booking"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export function Schedule({ consultantId }: { consultantId: string }) {
  const router = useRouter()
  const today = useMemo(() => {
    const t = new Date()
    return new Date(t.getFullYear(), t.getMonth(), t.getDate())
  }, [])
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() })
  const [date, setDate] = useState<string | null>(null)
  const [slot, setSlot] = useState<string | null>(null)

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

  return (
    <div className="mx-auto w-full max-w-[736px]">
      <Link
        href={`/consultants/${consultantId}`}
        className="inline-flex items-center gap-2 text-sm text-slate-600"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>

      <section className="mt-4 rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-8">
        <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.6px] text-slate-900">Select Date &amp; Time</h1>
        <p className="mt-1 text-sm text-slate-500">Choose a convenient slot for your consultation.</p>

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
                onClick={() => setDate(iso)}
                className={`mx-auto h-9 w-[96px] max-w-full rounded-lg text-sm ${
                  selected ? "bg-orange-600 font-semibold text-white" : "text-slate-700"
                } ${past ? "opacity-30" : selected ? "" : "hover:bg-orange-50"}`}
              >
                {day}
              </button>
            )
          })}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#f1ece6] pt-6 sm:grid-cols-3">
          {SLOTS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={slot === s}
              onClick={() => setSlot(s)}
              className={`h-[42px] rounded-lg border text-sm ${
                slot === s
                  ? "border-orange-600 bg-orange-600 font-semibold text-white shadow-md"
                  : "border-[#e7e5e4] bg-white text-slate-700 hover:border-orange-300"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <UIButton
          type="button"
          disabled={!date || !slot}
          onClick={() =>
            router.push(
              `/consultants/${consultantId}/review?date=${date}&slot=${encodeURIComponent(slot ?? "")}`,
            )
          }
          className="mt-6 h-[52px] w-full rounded-xl bg-orange-600 text-base font-semibold text-white hover:bg-orange-600/90 disabled:bg-[#828189] disabled:opacity-100"
        >
          Continue
        </UIButton>
      </section>
    </div>
  )
}
