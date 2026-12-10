import Link from "next/link"
import { signOut } from "../app/actions/auth"
import { DropdownDetails } from "./dropdown-details"

type NavLink = { label: string; href: string }

/** Small-screen navigation. `<details>` works without JS; client wrapper adds click-outside/Escape dismissal. */
export function MobileMenu({ links, signedIn, hideSignIn }: { links: NavLink[]; signedIn: boolean; hideSignIn?: boolean }) {
  return (
    <DropdownDetails className="group relative lg:hidden">
      <summary
        aria-label="Open menu"
        className="flex cursor-pointer list-none rounded-xl border border-slate-200 p-2.5 [&::-webkit-details-marker]:hidden"
      >
        <img alt="" src="/landing/menu.svg" className="size-6" />
      </summary>
      <nav
        aria-label="Mobile"
        className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-2xl border border-[#ebe5df] bg-white shadow-xl"
      >
        {links.map((l) => (
          <Link key={l.label} href={l.href} className="block px-4 py-3 text-sm font-medium text-slate-900 hover:bg-orange-50">
            {l.label}
          </Link>
        ))}
        <div className="border-t border-[#f1ece6]">
          {signedIn ? (
            <>
              <Link href="/account" className="block px-4 py-3 text-sm font-medium text-slate-900 hover:bg-orange-50">
                Account
              </Link>
              <form action={signOut}>
                <button type="submit" className="block w-full px-4 py-3 text-left text-sm font-medium text-slate-900 hover:bg-orange-50">
                  Sign out
                </button>
              </form>
            </>
          ) : hideSignIn ? null : (
            <Link href="/sign-in" className="block px-4 py-3 text-sm font-semibold text-orange-600 hover:bg-orange-50">
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </DropdownDetails>
  )
}
