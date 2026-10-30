import { PageShell } from "../../../components/page-shell"
import { SubmittedClient } from "../../../components/order/submitted-client"

export default function SubmittedPage() {
  return (
    <PageShell
      footer={
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 sm:flex-row">
          <span>© 2025 Total Vastu. All ancient Vedic principles preserved with precision.</span>
          <span className="flex gap-6">
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
            <a href="#">Consultant Certification</a>
          </span>
        </div>
      }
    >
      <SubmittedClient />
    </PageShell>
  )
}
