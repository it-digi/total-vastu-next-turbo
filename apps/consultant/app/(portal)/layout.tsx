import type { ReactNode } from "react"
import { PortalShell } from "../../components/portal/shell"
import { requireConsultant } from "../../lib/auth/consultant"
import { getBadges } from "../../lib/queries/badges"

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const me = await requireConsultant("/")
  return <PortalShell me={me} badges={await getBadges(me)}>{children}</PortalShell>
}
