import { PageShell } from "../../components/page-shell"
import { ReportsList } from "../../components/reports/reports-list"

export default function ReportsPage() {
  return (
    <PageShell
      active="Reports"
      footer="© 2025 Total Vastu. Practical, authentic, and scientific space harmonisation."
    >
      <ReportsList />
    </PageShell>
  )
}
