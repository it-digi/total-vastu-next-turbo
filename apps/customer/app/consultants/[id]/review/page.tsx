import { notFound, redirect } from "next/navigation"
import { PageShell } from "../../../../components/page-shell"
import { AppointmentReview } from "../../../../components/consultants/appointment-review"
import { getBooking } from "../../../../lib/queries/bookings"
import { getConsultant } from "../../../../lib/queries/consultants"
import { isUuid } from "../../../../lib/uuid"

export default async function AppointmentReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ booking?: string }>
}) {
  const [{ id }, { booking: bookingId }] = await Promise.all([params, searchParams])
  const consultant = await getConsultant(id)
  if (!consultant) notFound()
  if (!bookingId || !isUuid(bookingId)) redirect(`/consultants/${id}/schedule`)

  const booking = await getBooking(bookingId)
  if (!booking || booking.consultant_id !== consultant.uuid) notFound()
  if (booking.status === "confirmed") redirect(`/consultants/${id}/confirmed?booking=${bookingId}`)
  const holdExpired = booking.hold_expires_at ? new Date(booking.hold_expires_at) <= new Date() : true
  if (booking.status !== "pending_payment" || holdExpired) redirect(`/consultants/${id}/schedule`)

  return (
    <PageShell active="Consultations">
      <AppointmentReview consultant={consultant} booking={booking} />
    </PageShell>
  )
}
