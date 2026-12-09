import { notFound, redirect } from "next/navigation"
import { PageShell } from "../../../../components/page-shell"
import { AskQuestion } from "../../../../components/reports/ask-question"
import { getFreeQuestionLimit, getQuestionThreads } from "../../../../lib/queries/questions"
import { getReportCard } from "../../../../lib/queries/reports"
import { isUuid } from "../../../../lib/uuid"

export default async function AskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const report = await getReportCard(id)
  if (!report || report.status !== "completed") notFound()

  const [limit, { threads }] = await Promise.all([getFreeQuestionLimit(id), getQuestionThreads(id)])
  const freeLeft = Math.max(0, limit - threads.length)
  // /questions sends customers with no thread back here, so with nothing asked (and nothing allowed) go elsewhere.
  if (freeLeft === 0) redirect(threads.length > 0 ? `/reports/${id}/questions` : "https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu")

  return (
    <PageShell
      active="Reports"
      footer="© 2026 Total Vastu. Certified Vedic Architecture Consultations."
    >
      <AskQuestion report={report} freeLeft={freeLeft} />
    </PageShell>
  )
}
