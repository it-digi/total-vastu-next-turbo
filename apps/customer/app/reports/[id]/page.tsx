import Link from "next/link"
import { notFound } from "next/navigation"
import { Download } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { PageShell } from "../../../components/page-shell"
import { Stepper } from "../../../components/order/stepper"
import { getReport } from "../../../lib/data"

const ACTIONS = [
  { title: "View Report (PDF)", sub: "Comprehensive 24-page analytical assessment", icon: "/icons/pdf.svg", tint: "bg-red-50" },
  { title: "View Directions Summary", sub: "Cardinal balance, entrance & room orientations", icon: "/icons/compass.svg", tint: "bg-orange-50" },
  { title: "Recommended Remedies", sub: "Non-demolition corrections, color codes & crystals", icon: "/icons/arch.svg", tint: "bg-sky-50" },
]

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const report = getReport(id)
  if (!report || report.status !== "completed") notFound()

  return (
    <PageShell active="Reports" footer="© 2025 Total Vastu Inc. All Vedic calculations preserved.">
      <Stepper current={7} />
      <div className="mx-auto mt-4 w-full max-w-[640px] lg:mt-8">
        <div className="relative text-center">
          <h1 className="text-[40px] font-semibold leading-[48px] tracking-[-1px] text-slate-900">Your Vastu Report</h1>
          <span className="mt-2 inline-block rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 text-xs font-medium text-orange-600 lg:absolute lg:right-0 lg:top-1 lg:mt-0">
            Delivery Finalized
          </span>
          <p className="mt-3 text-base text-slate-600">Complete analysis with direction summary and remedies.</p>
        </div>

        <div className="mt-8 rounded-2xl border border-[#ebe5df] bg-white p-5">
          <div className="relative h-[224px] overflow-hidden rounded-xl">
            <img alt="" src="/photos/villa.jpg" className="size-full object-cover" />
            <span className="absolute bottom-3 left-3 rounded bg-orange-600 px-2 py-1 text-[11px] font-semibold text-white">
              Analyzed Property
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 px-1">
            <h2 className="text-xl font-semibold text-slate-900">{report.title}</h2>
            <p className="text-xs text-slate-600">{report.location.replace(",", ",")} • Residential</p>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#f1ece6] px-1 pt-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
              <img alt="" src="/icons/check-green.svg" className="size-3.5" /> Completed
            </span>
            <span>
              Delivered on <strong className="font-semibold text-slate-900">12 Jan 2025</strong>
            </span>
          </div>
        </div>

        <ul className="mt-3.5 flex flex-col gap-3">
          {ACTIONS.map((a) => (
            <li key={a.title}>
              <a
                href="#"
                className="flex items-center gap-4 rounded-xl border border-[#ebe5df] bg-white p-4"
              >
                <span className={`flex size-11 items-center justify-center rounded-xl ${a.tint}`}>
                  <img alt="" src={a.icon} className="size-6" />
                </span>
                <span className="flex-1">
                  <span className="block text-base font-semibold text-slate-900">{a.title}</span>
                  <span className="block text-xs text-slate-600">{a.sub}</span>
                </span>
                <img alt="" src="/icons/chevron-right.svg" className="size-5" />
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row">
          <UIButton
            asChild
            variant="outline"
            className="h-12 flex-1 rounded-xl border-orange-600 bg-white text-sm font-medium text-orange-600 hover:bg-orange-50"
          >
            <Link href="/consultants">Talk To Consultants</Link>
          </UIButton>
          <UIButton
            asChild
            className="h-12 flex-1 rounded-xl bg-orange-600 text-base font-semibold text-white shadow-md hover:bg-orange-600/90"
          >
            <a href="#">
              <Download className="!size-4" aria-hidden /> Download Report
            </a>
          </UIButton>
        </div>
        <p className="mt-3 text-center text-xs text-slate-400">
          PDF format (2.4 MB) • Secured &amp; Digitally Verified
        </p>
        <p className="mt-2 text-center text-sm">
          <Link href={`/reports/${report.id}/ask`} className="font-medium text-orange-600">
            Have a question about this report? Ask for free
          </Link>
        </p>
      </div>
    </PageShell>
  )
}
