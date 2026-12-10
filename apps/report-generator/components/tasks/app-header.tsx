import Link from "next/link"
import { LogOut } from "lucide-react"
import { signOut } from "../../app/actions/auth"

export function AppHeader({ phoneLabel }: { phoneLabel: string }) {
  return (
    <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between gap-4 border-b border-[#ebe5df] bg-white px-4 sm:px-8">
      <Link href="/" aria-label="Total Vastu report generator home" className="inline-flex items-center gap-3">
        <img alt="Total Vastu" src="/logo.png" className="h-11 w-[140px]" />
        <span className="hidden rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-orange-600 sm:inline">
          Report generator
        </span>
      </Link>
      <div className="flex items-center gap-4">
        <span className="hidden text-sm text-slate-500 sm:inline">{phoneLabel}</span>
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#ebe5df] px-3 text-sm font-medium text-slate-700 hover:bg-[#fffbf5]"
          >
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </form>
      </div>
    </header>
  )
}
