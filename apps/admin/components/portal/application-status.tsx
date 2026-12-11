export const APPLICATION_STATUSES = ["new", "approved", "rejected"] as const

const STATUS: Record<string, { label: string; tone: string }> = {
  new: { label: "New", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  approved: { label: "Approved", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  rejected: { label: "Rejected", tone: "bg-slate-100 text-slate-600 ring-slate-200" },
}

export const applicationStatusLabel = (status: string) => STATUS[status]?.label ?? status

export function ApplicationStatus({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "bg-slate-100 text-slate-600 ring-slate-200" }
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${s.tone}`}>{s.label}</span>
}
