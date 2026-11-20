import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, FileText } from "lucide-react"
import { requireConsultant } from "../../../../lib/auth/consultant"
import { cap, fmtDayTime } from "../../../../lib/format"
import { getReport } from "../../../../lib/queries/reports"

export const dynamic = "force-dynamic"

const card = "rounded-2xl border border-[#ebe5df] bg-white p-6"
const size = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Read-only view of a delivered report the client shared by booking this consultant. */
export default async function ReportPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  const me = await requireConsultant(`/reports/${orderId}`)
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound()
  const r = await getReport(me, orderId)
  if (!r) notFound()
  const facts = Object.entries(r.analysis).filter(([, v]) => typeof v === "string" || typeof v === "number")

  return (
    <>
      <Link href="/reports" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft className="size-4" aria-hidden /> Back to Reports</Link>
      <h1 className="mt-4 text-[32px] font-bold leading-10 tracking-tight">Vastu Report</h1>
      <p className="mt-1 text-[15px] text-slate-500">
        {r.client} · {r.order.orderNumber} · {r.order.name} · {cap(r.order.propertyType)}
        {r.startsAt ? ` · consultation ${fmtDayTime(r.startsAt)}` : ""}
      </p>

      <section className={`${card} mt-6 flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><FileText className="size-5" aria-hidden /></span>
          <div>
            <p className="font-semibold">Report PDF</p>
            <p className="text-sm text-slate-500">
              Version {r.version}{r.pages ? ` · ${r.pages} pages` : ""}{r.sizeBytes ? ` · ${size(r.sizeBytes)}` : ""}
            </p>
          </div>
        </div>
        {r.pdfUrl ? (
          <a href={r.pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-600/90">Open report</a>
        ) : (
          <span className="text-sm text-slate-500">The PDF is unavailable right now. Try again shortly.</span>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="text-lg font-semibold">Summary</h2>
          <dl className="mt-3 grid gap-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Address</dt><dd className="text-right font-medium">{r.order.address || "—"}</dd></div>
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-slate-500">{cap(k.replace(/([A-Z])/g, " $1").toLowerCase())}</dt><dd className="text-right font-medium">{String(v)}</dd></div>
            ))}
          </dl>
          {r.directions.length > 0 && (
            <>
              <h3 className="mt-5 font-semibold">Direction findings</h3>
              <ul className="mt-2 flex flex-col gap-2 text-sm">
                {r.directions.map((d, i) => <li key={i}><span className="font-medium">{d.direction}:</span> <span className="text-slate-600">{d.note}</span></li>)}
              </ul>
            </>
          )}
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold">Remedies ({r.remedies.length})</h2>
          {r.remedies.length === 0 ? <p className="mt-3 text-sm text-slate-500">None recorded.</p> : (
            <ul className="mt-3 flex flex-col gap-3 text-sm">
              {r.remedies.map((m, i) => <li key={i}><p className="font-medium">{m.title}</p><p className="whitespace-pre-line text-slate-600">{m.detail}</p></li>)}
            </ul>
          )}
        </section>
      </div>

      {r.consultationId && <p className="mt-6 text-sm"><Link href={`/consultations/${r.consultationId}`} className="font-medium text-orange-600">Open the consultation →</Link></p>}
    </>
  )
}
