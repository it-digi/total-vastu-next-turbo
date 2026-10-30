import { notFound } from "next/navigation"
import { PageShell } from "../../../../components/page-shell"
import { Schedule } from "../../../../components/consultants/schedule"
import { getConsultant } from "../../../../lib/data"

export default async function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!getConsultant(id)) notFound()
  return (
    <PageShell
      active="Consultations"
      footer="© 2025 Total Vastu. Ancient Vedic Wisdom for Modern Living."
    >
      <Schedule consultantId={id} />
    </PageShell>
  )
}
