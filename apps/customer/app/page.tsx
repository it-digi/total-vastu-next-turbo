import type { Metadata, Viewport } from "next"
import { LandingPage } from "../components/landing/landing-page"

export const metadata: Metadata = {
  title: "Total Vastu | End-to-end Vastu solution, from floor plan to final conclusion",
  description:
    "Share your floor plan and house direction. Vastu experts analyse every zone and room of your home or industrial property and give you a final conclusion with simple remedies, no demolition needed, in 24 to 48 hours.",
  openGraph: {
    title: "Total Vastu | End-to-end Vastu solution",
    description: "A complete Vastu solution from your floor plan: expert analysis, a final conclusion and simple remedies in 24 to 48 hours.",
    type: "website",
    siteName: "Total Vastu",
    locale: "en_IN",
  },
}

export const viewport: Viewport = { themeColor: "#d71920" }

export default function Page() {
  return <LandingPage />
}
