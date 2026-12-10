import Link from "next/link"
import { Avatar } from "../../../components/portal/avatar"
import { requireConsultant } from "../../../lib/auth/consultant"
import { cap, fmtDayTime } from "../../../lib/format"
import { listReportRows } from "../../../lib/queries/reports"

export const dynamic = "force-dynamic"

export default async function ReportsPage() {
  const me = await requireConsultant("/reports")
  const rows = await listReportRows(me)

  return (
    <>
      <h1 className="text-[32px] font-bold leading-10 tracking-tight">Reports</h1>
      <p className="mt-1 text-[15px] text-slate-500">Vastu reports your clients shared with you by booking a consultation.</p>

      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[#ebe5df] bg-white p-10 text-center text-sm text-slate-500">
          No reports yet. A client&apos;s report appears here once they have booked a consultation with you.
        </p>
      ) : (
        <div className="mt-6 overflow-hidden rounded-2xl border border-[#ebe5df] bg-white">
          <div className="hidden grid-cols-[1.5fr_1.1fr_1fr_1.2fr] bg-[#fdfcf9] px-6 py-4 text-sm text-slate-500 md:grid">
            <span>Client</span><span>Consultation</span><span>Property Type</span><span className="text-right">Actions</span>
          </div>
          <ul className="divide-y divide-[#ebe5df]">
            {rows.map((r) => (
              <li key={r.orderId} className="grid items-center gap-3 px-6 py-4 md:grid-cols-[1.5fr_1.1fr_1fr_1.2fr]">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.client.name} src={r.client.avatarUrl} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.client.name}</p>
                    <p className="truncate text-sm text-slate-500">{r.property?.name ?? "—"}</p>
                  </div>
                </div>
                <span className="text-sm text-slate-700">{fmtDayTime(r.startsAt)}</span>
                <span className="text-sm text-slate-700">{r.property ? cap(r.property.type) : "—"}</span>
                <div className="flex items-center gap-2 md:justify-end">
                  <Link href={`/consultations/${r.id}`} className="inline-flex h-9 items-center rounded-lg border border-[#ebe5df] px-5 text-sm font-medium">Consultation</Link>
                  <Link href={`/reports/${r.orderId}`} className="inline-flex h-9 items-center rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-600/90">View report</Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
