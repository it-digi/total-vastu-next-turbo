import Link from "next/link"
import { Logo } from "./logo"

const NAV_LINKS = [
  { label: "Reports", href: "/reports" },
  { label: "Consultations", href: "/consultants" },
  { label: "Learn", href: "/" },
]

export function SiteHeader({
  bordered = true,
  active,
}: {
  bordered?: boolean
  active?: "Reports" | "Consultations"
}) {
  return (
    <header
      className={
        bordered
          ? "relative z-10 w-full border-b border-[#ece6de] bg-white/80 backdrop-blur-[6px]"
          : "w-full border-b border-cream-line bg-white/80 backdrop-blur-[6px] lg:border-0 lg:bg-transparent lg:backdrop-blur-none"
      }
    >
      <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-4 lg:px-8">
        <Logo />
        <nav className="hidden items-center gap-8 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className={`text-sm font-medium leading-5 ${
                link.label === active ? "text-orange-600" : "text-slate-600"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <Link
          href="/sign-in"
          aria-label="Account"
          className="hidden rounded-full border border-slate-200 p-[5px] lg:flex"
        >
          <span className="relative block size-9 overflow-hidden rounded-full border border-amber-200">
            <img alt="" src="/landing/profile.jpg" className="size-full object-cover" />
          </span>
        </Link>
        <button
          type="button"
          aria-label="Open menu"
          className="flex rounded-xl border border-slate-200 p-2.5 lg:hidden"
        >
          <img alt="" src="/landing/menu.svg" className="size-6" />
        </button>
      </div>
    </header>
  )
}
