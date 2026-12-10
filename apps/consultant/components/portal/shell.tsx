import type { ReactNode } from "react"
import Link from "next/link"
import { ChevronDown, HelpCircle, LogOut, Menu } from "lucide-react"
import { signOut } from "../../app/actions/auth"
import type { Me } from "../../lib/auth/consultant"
import { Avatar } from "./avatar"
import { Nav } from "./nav"

type Badges = Record<"messages" | "notifications", number>

function Logo() {
  return (
    <Link href="/" aria-label="Total Vastu home" className="inline-flex">
      <img alt="Total Vastu" src="/logo.png" className="h-11 w-[140px]" />
    </Link>
  )
}

function Support() {
  return (
    <div className="rounded-2xl bg-orange-50 p-4">
      <p className="text-sm font-semibold text-slate-900">Need help?</p>
      <p className="mt-1 text-xs leading-4 text-slate-500">Visit our help centre or contact support.</p>
      <span
        aria-disabled
        title="Coming soon"
        className="mt-3 flex h-9 cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-[#ebe5df] bg-white text-xs font-medium text-slate-900"
      >
        <HelpCircle className="size-3.5" aria-hidden /> Contact Support
      </span>
    </div>
  )
}

export function PortalShell({ me, badges, children }: { me: Me; badges: Badges; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#fdfcf9] text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-4 border-r border-[#ebe5df] bg-white p-4 lg:flex">
        <Logo />
        <Nav badges={badges} />
        <Support />
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between gap-4 border-b border-[#ebe5df] bg-white px-4 sm:px-8">
          <details className="group relative lg:hidden">
            <summary aria-label="Open menu" className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg border border-[#ebe5df]">
              <Menu className="size-5" aria-hidden />
            </summary>
            <div className="absolute left-0 top-12 flex h-[calc(100vh-96px)] w-64 flex-col gap-4 overflow-y-auto rounded-2xl border border-[#ebe5df] bg-white p-4 shadow-lg">
              <Nav badges={badges} />
              <Support />
            </div>
          </details>
          <div className="lg:hidden">
            <Logo />
          </div>

          <details className="relative ml-auto">
            <summary className="flex cursor-pointer list-none items-center gap-3">
              <Avatar name={me.name} src={me.photoUrl} />
              <span className="hidden text-left sm:block">
                <span className="block text-sm font-semibold leading-4">{me.name}</span>
                <span className="block text-xs text-slate-500">Consultant</span>
              </span>
              <ChevronDown className="size-4 text-slate-500" aria-hidden />
            </summary>
            <form action={signOut} className="absolute right-0 top-12 w-44 rounded-xl border border-[#ebe5df] bg-white p-1.5 shadow-lg">
              <button type="submit" className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-sm text-slate-700 hover:bg-orange-50">
                <LogOut className="size-4" aria-hidden /> Sign out
              </button>
            </form>
          </details>
        </header>
        <main className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-10">{children}</main>
      </div>
    </div>
  )
}
