import type { Metadata, Viewport } from "next"
import { LandingPage } from "../components/landing/landing-page"

export const metadata: Metadata = {
  title: "Total Vastu | End-to-end Vastu solution, from floor plan to final conclusion",
  description:
    "Share your floor plan and house direction. Vastu experts analyse every zone and room of your home or industrial property and give you a final conclusion with simple remedies, no demolition needed, in 24 to 48 hours.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Total Vastu | End-to-end Vastu solution",
    description:
      "Share your floor plan. Our Vastu experts analyse all 16 zones and send a final conclusion with simple remedies, no demolition, in 24 to 48 hours.",
    url: "/",
    type: "website",
    siteName: "Total Vastu",
    locale: "en_IN",
  },
}

export const viewport: Viewport = { themeColor: "#d71920" }

export default function Page() {
  return <LandingPage />
}
