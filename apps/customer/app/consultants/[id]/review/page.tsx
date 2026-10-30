import { Suspense } from "react"
import { notFound } from "next/navigation"
import { PageShell } from "../../../../components/page-shell"
import { AppointmentReview } from "../../../../components/consultants/appointment-review"
import { getConsultant } from "../../../../lib/data"

export default async function AppointmentReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const consultant = getConsultant(id)
  if (!consultant) notFound()
  return (
    <PageShell active="Consultations">
      <Suspense>
        <AppointmentReview consultant={consultant} />
      </Suspense>
    </PageShell>
  )
}
