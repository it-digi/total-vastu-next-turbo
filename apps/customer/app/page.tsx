import type { Metadata, Viewport } from "next"
import { LandingPage } from "../components/landing/landing-page"
import { KEYWORDS } from "../lib/site"

const TITLE = "Online Vastu Consultant for Home & Factory | Total Vastu"
const DESCRIPTION =
  "Online Vastu consultation by expert Vastu consultants. Share your floor plan and get a complete home, flat or factory Vastu solution in 24 to 48 hours."
const SHARE_DESCRIPTION =
  "Share your floor plan. Our Vastu experts analyse all 16 zones and send a complete solution with simple corrections, no demolition, in 24 to 48 hours."

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: Object.values(KEYWORDS).flat(),
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  category: "Vastu consultation",
  openGraph: {
    title: "Total Vastu | Online Vastu consultant, from floor plan to final solution",
    description: SHARE_DESCRIPTION,
    url: "/",
    type: "website",
    siteName: "Total Vastu",
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "Total Vastu | Online Vastu consultant, from floor plan to final solution",
    description: SHARE_DESCRIPTION,
  },
}

// Rebuild the page HTML every hour so the daily "properties solved" count is current for search engines too.
export const revalidate = 3600

export const viewport: Viewport = { themeColor: "#d71920" }

export default function Page() {
  return <LandingPage />
}
