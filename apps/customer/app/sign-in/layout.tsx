import type { Metadata } from "next"

/** Sign-in is for customers, not search results. */
export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } }

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return children
}
