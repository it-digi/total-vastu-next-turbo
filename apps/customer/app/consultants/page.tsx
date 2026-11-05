import { PageShell } from "../../components/page-shell"
import { ConsultantList } from "../../components/consultants/consultant-list"
import { listConsultants } from "../../lib/queries/consultants"

export default async function ConsultantsPage() {
  const consultants = await listConsultants()
  return (
    <PageShell active="Consultations">
      <ConsultantList consultants={consultants} />
    </PageShell>
  )
}
