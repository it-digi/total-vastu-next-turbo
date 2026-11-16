import Link from "next/link"
import { Avatar } from "../../../components/portal/avatar"
import { requireConsultant } from "../../../lib/auth/consultant"
import { cap, fmtDayTime } from "../../../lib/format"
import { listReportRows, type ReportState } from "../../../lib/queries/reports"

export const dynamic = "force-dynamic"

const TABS: { id: ReportState; label: string }[] = [
  { id: "todo", label: "To Do" },
  { id: "draft", label: "Drafts" },
  { id: "delivered", label: "Delivered" },
]
const PILL: Record<ReportState, [string, string]> = {
  todo: ["Not started", "bg-slate-100 text-slate-600"],
  draft: ["Draft", "bg-amber-50 text-amber-700"],
  delivered: ["Delivered", "bg-emerald-50 text-emerald-700"],
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string; sent?: string }> }) {
  const me = await requireConsultant("/reports")
  const sp = await searchParams
  const active = TABS.find((t) => t.id === sp.tab)?.id ?? "todo"
  const all = await listReportRows(me)
  const rows = all.filter((r) => r.reportState === active)

  return (
    <>
      <h1 className="text-[32px] font-bold leading-10 tracking-tight">Reports</h1>
      <p className="mt-1 text-[15px] text-slate-500">Create and send Vastu reports for your clients.</p>
      {sp.sent && <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">Report sent to the client.</p>}

      <div role="tablist" aria-label="Filter reports" className="mt-6 flex gap-6 overflow-x-auto border-b border-[#ebe5df]">
        {TABS.map((t) => (
          <Link
            key={t.id}
            role="tab"
            aria-selected={t.id === active}
            href={t.id === "todo" ? "/reports" : `/reports?tab=${t.id}`}
            className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-medium ${t.id === active ? "border-orange-600 text-orange-600" : "border-transparent text-slate-600"}`}
          >
            {t.label} ({all.filter((r) => r.reportState === t.id).length})
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[#ebe5df] bg-white p-10 text-center text-sm text-slate-500">Nothing here.</p>
      ) : (
        <div className="mt-6 overflow-hidden rounded-2xl border border-[#ebe5df] bg-white">
          <div className="hidden grid-cols-[1.5fr_1.1fr_1fr_1fr_1.2fr] bg-[#fdfcf9] px-6 py-4 text-sm text-slate-500 md:grid">
            <span>Client</span><span>Date &amp; Time</span><span>Property Type</span><span>Status</span><span className="text-right">Actions</span>
          </div>
          <ul className="divide-y divide-[#ebe5df]">
            {rows.map((r) => (
              <li key={r.orderId} className="grid items-center gap-3 px-6 py-4 md:grid-cols-[1.5fr_1.1fr_1fr_1fr_1.2fr]">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.client.name} src={r.client.avatarUrl} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.client.name}</p>
                    <p className="truncate text-sm text-slate-500">{r.property?.name ?? "—"}</p>
                  </div>
                </div>
                <span className="text-sm text-slate-700">{fmtDayTime(r.startsAt)}</span>
                <span className="text-sm text-slate-700">{r.property ? cap(r.property.type) : "—"}</span>
                <span><span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${PILL[r.reportState][1]}`}>{PILL[r.reportState][0]}</span></span>
                <div className="flex items-center gap-2 md:justify-end">
                  <Link href={`/consultations/${r.id}`} className="inline-flex h-9 items-center rounded-lg border border-[#ebe5df] px-5 text-sm font-medium">View</Link>
                  {r.reportState !== "delivered" && (
                    <Link href={`/reports/${r.orderId}`} className="inline-flex h-9 items-center rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-600/90">
                      {r.reportState === "draft" ? "Continue" : "Create Report"}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
