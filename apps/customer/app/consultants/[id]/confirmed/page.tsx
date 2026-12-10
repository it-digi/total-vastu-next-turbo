import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Calendar, CalendarCheck, Check, ChevronRight, Clock, Info, Video } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { LegalFooter, PageShell } from "../../../../components/page-shell"
import { ConsultantAvatar } from "../../../../components/consultants/avatar"
import { RealtimeRefresh } from "../../../../components/realtime-refresh"
import { buildIcs, fmtDate, fmtTime } from "../../../../lib/booking"
import { getBooking } from "../../../../lib/queries/bookings"
import { getConsultant } from "../../../../lib/queries/consultants"
import { isUuid } from "../../../../lib/uuid"

export default async function BookingConfirmedPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ booking?: string }>
}) {
  const [{ id }, { booking: bookingId = "" }] = await Promise.all([params, searchParams])
  const consultant = await getConsultant(id)
  if (!consultant || !isUuid(bookingId)) notFound()

  const booking = await getBooking(bookingId)
  if (!booking || booking.consultant_id !== consultant.uuid) notFound()
  if (booking.status === "pending_payment") redirect(`/consultants/${id}/review?booking=${bookingId}`)
  if (booking.status !== "confirmed" && booking.status !== "completed") redirect(`/consultants/${id}/schedule`)

  const start = new Date(booking.starts_at)
  const end = new Date(booking.ends_at)
  const rows = [
    { icon: <Calendar className="size-4 text-orange-600" aria-hidden />, label: "Date", value: fmtDate(start) },
    {
      icon: <Clock className="size-4 text-orange-600" aria-hidden />,
      label: "Time",
      value: `${fmtTime(start)} - ${fmtTime(end)} IST (${consultant.durationMins} mins)`,
    },
  ]

  return (
    <PageShell
      active="Consultations"
      footer={<LegalFooter left="© 2026 Total Vastu. All rights reserved." />}
    >
      <RealtimeRefresh channel={`booking:${bookingId}`} watch={[{ table: "bookings", filter: `id=eq.${bookingId}` }]} />
      <section className="mx-auto w-full max-w-[736px] rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-10">
        <div className="flex flex-col items-center text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-emerald-500 shadow-[0_8px_20px_rgba(16,185,129,0.25)]">
            <Check className="size-9 text-white" strokeWidth={3} aria-hidden />
          </span>
          <h1 className="mt-8 text-[32px] font-semibold leading-10 tracking-[-0.8px] text-slate-900">
            Booking Confirmed!
          </h1>
          <p className="mt-2 text-base text-slate-600">
            Your live Vastu consultation has been scheduled successfully.
          </p>
        </div>

        <div className="mt-8 rounded-2xl border border-orange-100 bg-[#fffaf3] px-6 py-4">
          <div className="flex items-center justify-between border-b border-[#f1e6d6] pb-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Consultant</span>
            <span className="flex items-center gap-3 text-sm font-medium text-slate-900">
              <ConsultantAvatar consultant={consultant} className="size-8 rounded-full border-2 border-amber-300" />
              {consultant.name}
            </span>
          </div>
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between border-b border-[#f1e6d6] py-3.5 text-sm">
              <span className="flex items-center gap-2.5 text-slate-600">
                {r.icon} {r.label}
              </span>
              <span className="font-medium text-slate-900">{r.value}</span>
            </div>
          ))}
          <div className="flex items-center justify-between border-b border-[#f1e6d6] py-3 text-sm">
            <span className="flex items-center gap-2.5 text-slate-600">
              <Video className="size-4 text-orange-600" aria-hidden /> Mode
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
              <span className="size-1.5 rounded-full bg-emerald-500" /> Online (Video Call)
            </span>
          </div>
          {booking.meet_url ? (
            <p className="flex items-center gap-2 pt-4 text-xs text-slate-600">
              <Info className="size-3.5 text-orange-600" aria-hidden />
              <a href={booking.meet_url} target="_blank" rel="noopener noreferrer" className="font-medium text-orange-600 underline">
                Join video call
              </a>
            </p>
          ) : (
            <p className="flex items-center gap-2 pt-4 text-xs text-slate-600">
              <Info className="size-3.5 text-orange-600" aria-hidden />
              Your video call link will appear here and be sent to your registered number before the session.
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <UIButton
            asChild
            variant="outline"
            className="h-[46px] flex-1 rounded-xl border-[#ebe5df] bg-white text-sm font-semibold text-slate-900"
          >
            <a
              href={buildIcs(booking.id, `Vastu consultation with ${consultant.name}`, start, consultant.durationMins)}
              download="vastu-consultation.ics"
            >
              <CalendarCheck className="!size-4 text-orange-600" aria-hidden /> Add to Calendar
            </a>
          </UIButton>
          <UIButton
            asChild
            className="h-[46px] flex-1 rounded-xl bg-orange-600 text-sm font-semibold text-white shadow-md hover:bg-orange-600/90"
          >
            <Link href="/reports">
              View Booking <ChevronRight className="!size-4" aria-hidden />
            </Link>
          </UIButton>
        </div>

        <p className="mt-6 flex items-center justify-center gap-2 border-t border-[#f1ece6] pt-6 text-xs text-slate-400">
          <span className="size-2.5 rounded-full bg-emerald-500" /> Step 4 of 4 completed
        </p>
      </section>
    </PageShell>
  )
}
