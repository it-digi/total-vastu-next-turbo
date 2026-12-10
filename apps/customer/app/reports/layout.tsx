import type { Metadata } from "next"

/** A customer's reports are private: never in search results. */
export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return children
}
