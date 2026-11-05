import { PageShell } from "../../components/page-shell"
import { RealtimeRefresh } from "../../components/realtime-refresh"
import { ReportsList } from "../../components/reports/reports-list"
import { requireUserId } from "../../lib/auth/user"
import { listReports } from "../../lib/queries/reports"

export default async function ReportsPage() {
  const userId = await requireUserId("/reports")
  const reports = await listReports()
  return (
    <PageShell
      active="Reports"
      footer="© 2025 Total Vastu. Practical, authentic, and scientific space harmonisation."
    >
      <RealtimeRefresh channel={`reports:${userId}`} watch={[{ table: "orders", filter: `user_id=eq.${userId}` }]} />
      <ReportsList reports={reports} />
    </PageShell>
  )
}
