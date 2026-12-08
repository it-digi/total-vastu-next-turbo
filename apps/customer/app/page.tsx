import type { Metadata, Viewport } from "next"
import { LandingPage } from "../components/landing/landing-page"

export const metadata: Metadata = {
  title: "Total Vastu | Vastu report for your home from your floor plan",
  description:
    "Share your floor plan and house direction. Vastu experts check every zone and room and send a clear report with simple remedies, no demolition needed, in 24 to 48 hours.",
  openGraph: {
    title: "Total Vastu | Vastu report for your home",
    description: "A complete Vastu report from your floor plan, checked by experts, with simple remedies in 24 to 48 hours.",
    type: "website",
    siteName: "Total Vastu",
    locale: "en_IN",
  },
}

export const viewport: Viewport = { themeColor: "#d71920" }

export default function Page() {
  return <LandingPage />
}
