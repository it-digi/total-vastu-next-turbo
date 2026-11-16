import { daysBetween } from "../../lib/format"
import type { Consultation } from "../../lib/queries/consultations"

export function StatusPill({ c, now = new Date() }: { c: Pick<Consultation, "status" | "bucket" | "startsAt">; now?: Date }) {
  const base = "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
  if (c.bucket === "upcoming") {
    const days = daysBetween(now, c.startsAt)
    return days <= 0 ? (
      <span className={`${base} bg-emerald-50 text-emerald-700`}>Upcoming</span>
    ) : (
      <span className={`${base} bg-slate-100 text-slate-600`}>In {days} day{days === 1 ? "" : "s"}</span>
    )
  }
  if (c.bucket === "in_progress") return <span className={`${base} bg-amber-50 text-amber-700`}>In Progress</span>
  if (c.bucket === "completed") return <span className={`${base} bg-emerald-50 text-emerald-700`}>Completed</span>
  return <span className={`${base} bg-red-50 text-red-600`}>{c.status === "no_show" ? "No-show" : "Cancelled"}</span>
}
