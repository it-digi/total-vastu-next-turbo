import { PageShell } from "../../components/page-shell"
import { ConsultantList } from "../../components/consultants/consultant-list"

export default function ConsultantsPage() {
  return (
    <PageShell active="Consultations">
      <ConsultantList />
    </PageShell>
  )
}
