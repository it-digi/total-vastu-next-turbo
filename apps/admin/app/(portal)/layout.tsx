import type { ReactNode } from "react"
import Link from "next/link"
import { signOut } from "../actions/auth"
import { requireAdmin } from "../../lib/auth/admin"

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const me = await requireAdmin("/")
  return (
    <div className="min-h-screen bg-[#fdfcf9] font-inter text-slate-900">
      <header className="flex h-16 items-center gap-6 border-b border-[#e2e2e4] bg-white px-6">
        <img alt="Total Vastu" src="/logo.png" className="h-9 w-[116px]" />
        <nav className="flex gap-4 text-sm font-medium text-slate-700">
          <Link href="/" className="hover:text-orange-600">Orders</Link>
          <Link href="/staff" className="hover:text-orange-600">Staff</Link>
          <Link href="/applications" className="hover:text-orange-600">Applications</Link>
        </nav>
        <span className="ml-auto text-sm text-slate-500">{me.phoneLabel}</span>
        <form action={signOut}>
          <button className="text-sm font-medium text-orange-600 hover:underline">Sign out</button>
        </form>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  )
}
