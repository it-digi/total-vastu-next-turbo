import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { AlertTriangle, ArrowLeft, ArrowRight, Calendar, Check, Clock, LockOpen, ShieldCheck } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { PageShell } from "../../../../components/page-shell"
import { RealtimeRefresh } from "../../../../components/realtime-refresh"
import { fmtDateTime } from "../../../../lib/format"
import { getFreeQuestionLimit, getQuestionThreads } from "../../../../lib/queries/questions"
import { getReportCard } from "../../../../lib/queries/reports"
import { isUuid } from "../../../../lib/uuid"

export default async function QuestionDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const report = await getReportCard(id)
  if (!report) notFound()

  const [limit, { threads, reportId }] = await Promise.all([getFreeQuestionLimit(id), getQuestionThreads(id)])
  if (!reportId) notFound()
  if (threads.length === 0) redirect(`/reports/${id}/ask`)
  const exhausted = threads.length >= limit

  return (
    <PageShell
      active="Reports"
      footer="© 2026 Total Vastu Technologies Pvt. Ltd. All rights reserved."
    >
      {/* replies from the Vastu team appear here live */}
      <RealtimeRefresh
        channel={`questions:${reportId}`}
        watch={[
          { table: "question_replies", event: "INSERT" },
          { table: "questions", filter: `report_id=eq.${reportId}` },
        ]}
      />
      <div className="mx-auto w-full max-w-[928px]">
        <div className="flex flex-col gap-4 border-b border-[#ebe5df] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link href="/reports" className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <ArrowLeft className="size-3.5" aria-hidden /> Back to Reports
            </Link>
            <h1 className="mt-1 text-[32px] font-semibold leading-10 tracking-[-0.8px] text-slate-900">
              Question Details
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <img alt="" src={report.image} className="size-14 rounded-lg object-cover" />
            <div>
              <p className="text-lg font-semibold text-slate-900">{report.title}</p>
              <p className="text-sm text-slate-600">{report.location}</p>
            </div>
          </div>
        </div>

        {threads.map((t) => (
          <div key={t.id}>
            <div className="mt-6 flex flex-col items-end">
              <p className="max-w-[560px] whitespace-pre-wrap break-words rounded-2xl border border-sky-100 bg-sky-50 px-5 py-4 text-lg text-slate-900">
                {t.body}
              </p>
              {t.attachment_url && (
                <a href={t.attachment_url} target="_blank" rel="noopener noreferrer" className="mt-2 text-xs font-medium text-orange-600">
                  View attachment
                </a>
              )}
              <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                {fmtDateTime(t.created_at)} <Check className="size-3.5 text-sky-500" aria-hidden />
              </p>
            </div>

            {t.replies.length === 0 ? (
              <p className="mt-6 flex items-center gap-2 rounded-xl border border-dashed border-orange-200 bg-white px-5 py-4 text-sm text-slate-600">
                <Clock className="size-4 text-orange-500" aria-hidden />
                Our Vastu specialist is reviewing your question. You&apos;ll be notified here as soon as they reply — usually within 24–48 hours.
              </p>
            ) : (
              t.replies.map((r) => (
                <div key={r.id} className="mt-6 flex gap-3">
                  <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-orange-500 text-white">
                    <ShieldCheck className="size-5" aria-hidden />
                    <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-white bg-emerald-500" />
                  </span>
                  <div className="max-w-[600px]">
                    <div className="rounded-2xl border border-orange-100 bg-white p-5">
                      <p className="flex items-center gap-2 border-b border-[#f1ece6] pb-3 text-xs font-semibold text-slate-900">
                        Team Response
                        <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[11px] font-medium text-orange-600">
                          Vastu Specialist
                        </span>
                      </p>
                      <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{r.body}</p>
                      {r.attachment_url && (
                        <a href={r.attachment_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-xs font-medium text-orange-700">
                          View reference
                        </a>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{fmtDateTime(r.created_at)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        ))}

        {exhausted && (
          <>
            <section className="mt-6 flex flex-col gap-5 rounded-2xl border border-amber-300 bg-[#fffbeb] p-6 sm:flex-row sm:items-center">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <AlertTriangle className="size-6" aria-hidden />
              </span>
              <div className="flex-1">
                <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
                  Free follow-up questions exhausted
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-amber-800">
                    LIMIT {threads.length}/{limit} USED
                  </span>
                </p>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  You have used all free follow-up questions for this report. To get further clarifications,
                  personalized layout adjustments, or in-depth remedial guidance, please schedule a live
                  consultation with an expert.
                </p>
              </div>
              <UIButton
                asChild
                className="h-11 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-600/90"
              >
                <Link href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu">
                  Book a Live Consultation <ArrowRight className="!size-4" aria-hidden />
                </Link>
              </UIButton>
            </section>

            <div className="mt-8 flex items-center gap-3 rounded-xl border border-[#ebe5df] bg-[#fffaf5] px-5 py-3">
              <LockOpen className="size-4 text-slate-400" aria-hidden />
              <p className="flex-1 text-sm text-slate-400">
                Free follow-up limit reached. Book a consultation to ask more questions...
              </p>
              <UIButton
                asChild
                className="h-9 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-600/90"
              >
                <Link href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu">
                  Book Consultation <Calendar className="!size-3.5" aria-hidden />
                </Link>
              </UIButton>
            </div>
            <p className="mt-3 text-center text-xs text-slate-400">
              Need immediate assistance? Live consultations start at ₹1,500 with certified Vastu Acharyas.
            </p>
          </>
        )}
      </div>
    </PageShell>
  )
}
