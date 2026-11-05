import Link from "next/link"
import { signOut } from "../app/actions/auth"
import { maskPhone } from "../lib/auth/phone"

export function AccountMenu({ phone }: { phone: string | null }) {
  return (
    <details className="group relative">
      <summary
        aria-label="Account"
        className="flex cursor-pointer list-none rounded-full border border-slate-200 p-[5px] [&::-webkit-details-marker]:hidden"
      >
        <span className="relative block size-9 overflow-hidden rounded-full border border-amber-200">
          <img alt="" src="/landing/profile.jpg" className="size-full object-cover" />
        </span>
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-2xl border border-[#ebe5df] bg-white shadow-xl">
        {phone && <p className="border-b border-[#f1ece6] px-4 py-3 text-xs text-slate-500">{maskPhone(phone)}</p>}
        <Link href="/account" className="block px-4 py-3 text-sm font-medium text-slate-900 hover:bg-orange-50">
          Account
        </Link>
        <form action={signOut}>
          <button type="submit" className="block w-full px-4 py-3 text-left text-sm font-medium text-slate-900 hover:bg-orange-50">
            Sign out
          </button>
        </form>
      </div>
    </details>
  )
}
