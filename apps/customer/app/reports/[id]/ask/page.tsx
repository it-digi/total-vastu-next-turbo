import { notFound } from "next/navigation"
import { PageShell } from "../../../../components/page-shell"
import { AskQuestion } from "../../../../components/reports/ask-question"
import { getReport } from "../../../../lib/data"

export default async function AskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const report = getReport(id)
  if (!report) notFound()
  return (
    <PageShell
      active="Reports"
      footer="© 2025 Total Vastu. Certified Vedic Architecture Consultations."
    >
      <AskQuestion report={report} />
    </PageShell>
  )
}
