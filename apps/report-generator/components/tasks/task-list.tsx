"use client"

import { useState } from "react"
import Link from "next/link"
import { CalendarClock, ChevronRight, ClipboardList, FileText, MapPin } from "lucide-react"
import { STATUS_LABEL, stageOf, type Stage, type TaskSummary } from "../../lib/tasks"

type Filter = "all" | Stage

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All tasks" },
  { id: "available", label: "Available" },
  { id: "preparing", label: "In progress" },
  { id: "done", label: "Delivered" },
]

const PILL: Record<Stage, string> = {
  available: "border-slate-200 bg-slate-50 text-slate-700",
  preparing: "border-amber-100 bg-amber-50 text-amber-700",
  done: "border-emerald-100 bg-emerald-50 text-emerald-700",
}
const DOT: Record<Stage, string> = { available: "bg-slate-400", preparing: "bg-amber-500", done: "bg-emerald-500" }

const fmtDue = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })

export function TaskList({ tasks, claimAction }: { tasks: TaskSummary[]; claimAction: (formData: FormData) => Promise<void> }) {
  const [filter, setFilter] = useState<Filter>("all")
  const stage = (t: TaskSummary) => stageOf(t.status, t.mine)
  const items = tasks.filter((t) => filter === "all" || stage(t) === filter)
  const count = (id: Filter) => (id === "all" ? tasks.length : tasks.filter((t) => stage(t) === id).length)

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Summary label="Available" value={count("available")} />
        <Summary label="In progress" value={count("preparing")} />
        <Summary label="Delivered" value={count("done")} className="col-span-2 lg:col-span-1" />
      </div>

      <div className="mt-8 flex gap-2 overflow-x-auto" role="tablist" aria-label="Filter tasks">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`shrink-0 rounded-full border px-4 py-2.5 text-sm font-medium ${
              filter === f.id ? "border-orange-200 bg-orange-50 text-orange-600" : "border-[#ebe5df] bg-white text-slate-700"
            }`}
          >
            {f.label} <span className="ml-1 text-xs opacity-70">{count(f.id)}</span>
          </button>
        ))}
      </div>

      <ul className="mt-5 flex flex-col gap-4">
        {items.map((t) => {
          const s = stage(t)
          return (
            <li key={t.id} className="flex flex-col gap-4 rounded-2xl border border-[#ebe5df] bg-white p-4 sm:flex-row sm:items-center sm:p-6">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <FileText className="size-6" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-lg font-semibold text-slate-900">{t.property}</h2>
                  <span className="text-xs text-slate-500">{t.orderNumber}</span>
                </div>
                <p className="mt-0.5 text-sm text-slate-600">
                  {t.client}{t.clientId ? ` (TV-${t.clientId})` : ""} · {t.floorCount} {t.floorCount === 1 ? "floor plan" : "floor plans"}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${PILL[s]}`}>
                    <span className={`size-1.5 rounded-full ${DOT[s]}`} />
                    {STATUS_LABEL[t.status] ?? t.status}
                  </span>
                  {t.address && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4 text-slate-400" aria-hidden /> {t.address}
                    </span>
                  )}
                  {t.due && (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock className="size-4 text-slate-400" aria-hidden /> Due {fmtDue(t.due)}
                    </span>
                  )}
                </div>
              </div>
              {t.mine ? (
                <Link
                  href={`/tasks/${t.id}`}
                  className="inline-flex h-[42px] items-center justify-center gap-1 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-700 max-sm:w-full"
                >
                  {s === "preparing" ? "Continue" : "View"}
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              ) : (
                <form action={claimAction} className="max-sm:w-full">
                  <input type="hidden" name="orderId" value={t.id} />
                  <button
                    type="submit"
                    className="inline-flex h-[42px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-700"
                  >
                    Claim &amp; start
                    <ChevronRight className="size-4" aria-hidden />
                  </button>
                </form>
              )}
            </li>
          )
        })}
        {items.length === 0 && (
          <li className="rounded-2xl border border-[#ebe5df] bg-white p-8 text-center text-sm text-slate-500">
            <ClipboardList className="mx-auto mb-2 size-6 text-slate-300" aria-hidden />
            No tasks here yet.
          </li>
        )}
      </ul>
    </>
  )
}

function Summary({ label, value, className = "" }: { label: string; value: number; className?: string }) {
  return (
    <div className={`rounded-2xl border border-[#ebe5df] bg-white p-5 ${className}`}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
    </div>
  )
}
