import { notFound } from "next/navigation"
import { PageShell } from "../../../../components/page-shell"
import { Schedule } from "../../../../components/consultants/schedule"
import { getConsultant } from "../../../../lib/queries/consultants"

export default async function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const consultant = await getConsultant(id)
  if (!consultant) notFound()
  return (
    <PageShell
      active="Consultations"
      footer="© 2026 Total Vastu. Ancient Vedic Wisdom for Modern Living."
    >
      <Schedule consultant={consultant} />
    </PageShell>
  )
}
