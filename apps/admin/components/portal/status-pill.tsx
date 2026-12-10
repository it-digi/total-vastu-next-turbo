import { STATUS_LABEL } from "../../lib/format"

const TONE: Record<string, string> = {
  paid: "bg-amber-50 text-amber-700",
  data_verification: "bg-blue-50 text-blue-700",
  report_preparation: "bg-blue-50 text-blue-700",
  in_review: "bg-violet-50 text-violet-700",
  delivered: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-red-50 text-red-600",
  refunded: "bg-red-50 text-red-600",
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${TONE[status] ?? "bg-slate-100 text-slate-600"}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  )
}
