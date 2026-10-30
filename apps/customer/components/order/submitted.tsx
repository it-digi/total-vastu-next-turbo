import Link from "next/link"
import { Clock } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { inr, REPORT_PRICE } from "../../lib/data"

type TimelineStep = {
  title: string
  detail: string
  state: "done" | "active" | "pending"
  icon: string
  meta?: string
}

const TIMELINE: TimelineStep[] = [
  { title: "Payment Confirmed", detail: `Order ID #VST-9428 • ${inr(REPORT_PRICE)}`, state: "done", icon: "/icons/check-white.svg" },
  {
    title: "Data Verification",
    detail: "Our certified architect is checking floor dimensions and compass orientation.",
    state: "active",
    icon: "/icons/doc.svg",
  },
  { title: "Report Preparation", detail: "Energy mapping and zone calculations", state: "pending", icon: "/icons/edit.svg" },
  { title: "Review & Approval", detail: "Final sign-off by Senior Acharya", state: "pending", icon: "/icons/shield.svg" },
  { title: "Final Delivery", detail: "Digital PDF delivery via Email & WhatsApp", state: "pending", icon: "/icons/doc-down.svg" },
]

export function SubmittedCard({ title, location }: { title: string; location: string }) {
  const paidAt = new Date().toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })

  return (
    <div className="mx-auto w-full max-w-[620px] rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-12">
      <div className="flex flex-col items-center text-center">
        <span className="flex size-24 items-center justify-center rounded-full bg-emerald-50">
          <img alt="" src="/icons/check-green-lg.svg" className="size-10" />
        </span>
        <h1 className="mt-8 text-[32px] font-semibold leading-10 tracking-[-0.8px] text-slate-900">
          Report Request Submitted!
        </h1>
        <p className="mt-3 max-w-[460px] text-base leading-6 text-slate-600">
          Your payment has been confirmed. We will start preparing your personalized Vastu report.
        </p>
      </div>

      <ol className="mx-auto mt-10 max-w-[460px]">
        {TIMELINE.map((step, i) => (
          <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
            {i < TIMELINE.length - 1 && (
              <span
                aria-hidden
                className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 ${
                  step.state === "done" ? "bg-orange-600" : "bg-slate-200"
                }`}
              />
            )}
            <span
              className={`relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border ${
                step.state === "done"
                  ? "border-orange-600 bg-orange-600"
                  : step.state === "active"
                    ? "border-orange-600 bg-white"
                    : "border-slate-200 bg-white"
              }`}
            >
              <img alt="" src={step.icon} className="size-3.5" />
            </span>
            <div className={`flex-1 ${step.state === "pending" ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <p
                  className={`text-base font-medium ${
                    step.state === "pending" ? "text-slate-500" : "text-slate-900"
                  }`}
                >
                  {step.title}
                </p>
                {step.state === "done" && <span className="text-xs text-slate-500">{paidAt}</span>}
                {step.state === "active" && (
                  <span className="rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-600">
                    In progress
                  </span>
                )}
                {step.state === "pending" && <span className="text-xs text-slate-400">Pending</span>}
              </div>
              <p className="mt-0.5 text-xs leading-4 text-slate-500">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-8 flex items-center gap-3 rounded-2xl border border-orange-100 bg-[#fffaf3] p-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-orange-100">
          <img alt="" src="/icons/building.svg" className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Property for audit</p>
          <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
          <p className="text-xs text-slate-500">{location}</p>
        </div>
        <Link href="/reports" className="text-xs font-medium text-orange-600">
          View details
        </Link>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <UIButton
          asChild
          variant="outline"
          className="h-12 rounded-xl border-[#ebe5df] bg-white px-6 text-sm font-semibold text-slate-900"
        >
          <a href="mailto:support@totalvastu.com">Contact Support</a>
        </UIButton>
        <UIButton asChild className="h-12 flex-1 rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-600/90">
          <Link href="/reports">Go to My Reports</Link>
        </UIButton>
      </div>
      <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500">
        <Clock className="size-3.5 text-orange-600" aria-hidden /> Estimated delivery within 24 to 48 hours
      </p>
    </div>
  )
}
