import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { ArrowLeft, ArrowRight, FileText } from "lucide-react"
import { requireConsultant } from "../../../../lib/auth/consultant"
import { cap } from "../../../../lib/format"
import { DIRECTIONS, PROPERTY_TYPES, getBuilder } from "../../../../lib/queries/reports"
import { deliverReport, saveAnalysis, saveRecommendations, uploadReportPdf } from "../actions"

export const dynamic = "force-dynamic"

const STEPS = ["Analysis", "Recommendations", "Finalize", "Send to Client"]
const KIND: Record<string, string> = { floor_plan: "Ground Floor Plan", compass_entrance: "Compass: Entrance", compass_center: "Compass: Center", compass_last_wall: "Compass: Last Wall" }
const input = "mt-1.5 h-12 w-full rounded-xl border border-[#ebe5df] bg-white px-4 text-[15px] outline-none focus:border-orange-600"
const primary = "inline-flex h-12 items-center gap-2 rounded-xl bg-orange-600 px-7 text-sm font-semibold text-white hover:bg-orange-600/90"
const size = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

export default async function BuilderPage({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<{ step?: string; error?: string }> }) {
  const { orderId } = await params
  const me = await requireConsultant(`/reports/${orderId}`)
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound()
  const data = await getBuilder(me, orderId)
  if (!data) notFound()
  if (data.order.status === "delivered") redirect("/reports?tab=delivered")

  const sp = await searchParams
  const { draft, order } = data
  // Never skip ahead of what has been saved: step N needs steps before it done.
  const step = Math.min(Math.max(Number(sp.step) || draft.step, 1), Math.max(draft.step, 1))
  const a = draft.analysis
  const rows = (n: number) => Array.from({ length: n })

  return (
    <>
      <Link href="/reports" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft className="size-4" aria-hidden /> Back to Reports</Link>
      <h1 className="mt-4 text-[32px] font-bold leading-10 tracking-tight">Create Vastu Report</h1>
      <p className="mt-1 text-[15px] text-slate-500">Step {step} of 4 · {STEPS[step - 1]}</p>

      <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => {
          const n = i + 1
          const reachable = n <= Math.max(draft.step, 1)
          return (
            <li key={s} className="flex flex-col items-center gap-2 text-center">
              {reachable ? (
                <Link href={`/reports/${orderId}?step=${n}`} aria-current={n === step ? "step" : undefined} className={`flex size-8 items-center justify-center rounded-full text-sm font-semibold ${n === step ? "bg-orange-600 text-white" : "bg-orange-100 text-orange-700"}`}>{n}</Link>
              ) : (
                <span className="flex size-8 items-center justify-center rounded-full border border-[#ebe5df] bg-white text-sm text-slate-400">{n}</span>
              )}
              <span className={`text-sm ${n === step ? "font-semibold text-orange-600" : "text-slate-400"}`}>{s}</span>
            </li>
          )
        })}
      </ol>

      {sp.error && <p role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">{sp.error}</p>}

      <section className="mt-6 rounded-2xl border border-[#ebe5df] bg-white p-7">
        {step === 1 && (
          <form action={saveAnalysis}>
            <input type="hidden" name="orderId" value={orderId} />
            <h2 className="text-2xl font-bold">Property Overview</h2>
            <p className="mt-1 text-sm text-slate-500">Review the property details and uploaded files.</p>
            <div className="mt-5">
              <p className="text-lg font-semibold">{cap(order.propertyType)} - {order.name}</p>
              <p className="text-sm text-slate-500">{order.address || "—"} · Client: {data.client}</p>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium">Property Type
                <select name="propertyType" defaultValue={a.propertyType ?? order.propertyType} className={input}>{PROPERTY_TYPES.map((t) => <option key={t} value={t}>{cap(t)}</option>)}</select>
              </label>
              <label className="block text-sm font-medium">Built-up Area
                <input name="builtUpArea" defaultValue={a.builtUpArea ?? ""} placeholder="2500 sq ft" maxLength={40} required className={input} />
              </label>
              <label className="block text-sm font-medium">Facing Direction
                <select name="facing" defaultValue={a.facing ?? ""} required className={input}><option value="" disabled>Select</option>{DIRECTIONS.map((d) => <option key={d}>{d}</option>)}</select>
              </label>
              <label className="block text-sm font-medium">Number of Floors
                <select name="floors" defaultValue={a.floors ?? ""} required className={input}><option value="" disabled>Select</option>{Array.from({ length: 10 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select>
              </label>
            </div>
            <p className="mt-6 text-sm font-medium">Uploaded Files</p>
            {data.files.length === 0 ? <p className="mt-2 text-sm text-slate-500">The client hasn&apos;t uploaded files.</p> : (
              <ul className="mt-2 grid gap-3 sm:grid-cols-2">
                {data.files.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-xl border border-[#ebe5df] p-3">
                    <span className="flex size-11 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><FileText className="size-5" aria-hidden /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{KIND[f.kind] ?? f.kind}</p><p className="truncate text-xs text-slate-500">{f.name} · {size(f.sizeBytes)}</p></div>
                    {f.url && <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-orange-600">Open</a>}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-8 flex justify-end"><button type="submit" className={primary}>Save &amp; Continue <ArrowRight className="size-4" aria-hidden /></button></div>
          </form>
        )}

        {step === 2 && (
          <form action={saveRecommendations}>
            <input type="hidden" name="orderId" value={orderId} />
            <h2 className="text-2xl font-bold">Recommendations</h2>
            <p className="mt-1 text-sm text-slate-500">Add direction notes and remedies. Empty rows are ignored.</p>
            <h3 className="mt-6 font-semibold">Direction notes</h3>
            <div className="mt-2 flex flex-col gap-3">
              {rows(Math.max(draft.directions.length + 2, 3)).map((_, i) => (
                <div key={i} className="grid gap-3 sm:grid-cols-[200px_1fr]">
                  <select name={`direction${i}`} defaultValue={draft.directions[i]?.direction ?? ""} aria-label={`Direction ${i + 1}`} className={input + " mt-0"}><option value="">Direction</option>{DIRECTIONS.map((d) => <option key={d}>{d}</option>)}</select>
                  <input name={`note${i}`} defaultValue={draft.directions[i]?.note ?? ""} maxLength={600} aria-label={`Note ${i + 1}`} placeholder="What the analysis found" className={input + " mt-0"} />
                </div>
              ))}
            </div>
            <h3 className="mt-8 font-semibold">Remedies</h3>
            <div className="mt-2 flex flex-col gap-3">
              {rows(Math.max(draft.remedies.length + 2, 3)).map((_, i) => (
                <div key={i} className="grid gap-3 sm:grid-cols-[240px_1fr]">
                  <input name={`title${i}`} defaultValue={draft.remedies[i]?.title ?? ""} maxLength={120} aria-label={`Remedy ${i + 1}`} placeholder="Remedy (e.g. Copper swastika)" className={input + " mt-0"} />
                  <input name={`detail${i}`} defaultValue={draft.remedies[i]?.detail ?? ""} maxLength={600} aria-label={`Remedy detail ${i + 1}`} placeholder="How to apply it" className={input + " mt-0"} />
                </div>
              ))}
            </div>
            <div className="mt-8 flex justify-between"><Link href={`/reports/${orderId}?step=1`} className="inline-flex h-12 items-center rounded-xl border border-[#ebe5df] px-6 text-sm font-medium">Back</Link><button type="submit" className={primary}>Save &amp; Continue <ArrowRight className="size-4" aria-hidden /></button></div>
          </form>
        )}

        {step === 3 && (
          <form action={uploadReportPdf} encType="multipart/form-data">
            <input type="hidden" name="orderId" value={orderId} />
            <h2 className="text-2xl font-bold">Finalize</h2>
            <p className="mt-1 text-sm text-slate-500">Upload the finished report PDF the client will download.</p>
            <label className="mt-6 block text-sm font-medium">Report PDF (up to 50 MB)
              <input type="file" name="file" accept="application/pdf" required className={input + " pt-3"} />
            </label>
            {draft.pdfPath && <p className="mt-3 text-sm text-emerald-700">A PDF is already uploaded. Choose another to replace it, or go to the next step.</p>}
            <div className="mt-8 flex justify-between">
              <Link href={`/reports/${orderId}?step=2`} className="inline-flex h-12 items-center rounded-xl border border-[#ebe5df] px-6 text-sm font-medium">Back</Link>
              <button type="submit" className={primary}>Upload &amp; Continue <ArrowRight className="size-4" aria-hidden /></button>
            </div>
          </form>
        )}

        {step === 4 && (
          <form action={deliverReport}>
            <input type="hidden" name="orderId" value={orderId} />
            <h2 className="text-2xl font-bold">Send to Client</h2>
            <p className="mt-1 text-sm text-slate-500">Check the summary. Sending delivers the report to {data.client} and notifies them.</p>
            <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-500">Property</dt><dd className="font-medium">{cap(a.propertyType ?? order.propertyType)} - {order.name}</dd></div>
              <div><dt className="text-slate-500">Facing · Area · Floors</dt><dd className="font-medium">{a.facing} · {a.builtUpArea} · {a.floors}</dd></div>
              <div><dt className="text-slate-500">Direction notes</dt><dd className="font-medium">{draft.directions.length}</dd></div>
              <div><dt className="text-slate-500">Remedies</dt><dd className="font-medium">{draft.remedies.length}</dd></div>
              <div className="sm:col-span-2"><dt className="text-slate-500">Report PDF</dt><dd className="font-medium">{draft.pdfPath ? "Uploaded" : "Missing"}</dd></div>
            </dl>
            <div className="mt-8 flex justify-between">
              <Link href={`/reports/${orderId}?step=3`} className="inline-flex h-12 items-center rounded-xl border border-[#ebe5df] px-6 text-sm font-medium">Back</Link>
              <button type="submit" disabled={!draft.pdfPath} className={primary + " disabled:opacity-50"}>Send Report <ArrowRight className="size-4" aria-hidden /></button>
            </div>
          </form>
        )}
      </section>
    </>
  )
}
