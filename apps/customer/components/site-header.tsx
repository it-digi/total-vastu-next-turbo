import Link from "next/link"
import { Logo } from "./logo"
import { AccountMenu } from "./account-menu"
import { MobileMenu } from "./mobile-menu"
import { NotificationBell, type NotificationItem } from "./notification-bell"
import { createClient } from "../lib/supabase/server"

const NAV_LINKS = [
  { label: "Reports", href: "/reports" },
  // { label: "Consultations", href: "/consultants" },
  { label: "Learn", href: "/" },
]

export async function SiteHeader({
  bordered = true,
  active,
  hideSignIn = false,
}: {
  bordered?: boolean
  /** on the sign-in pages themselves */
  hideSignIn?: boolean
  active?: "Reports" | "Consultations"
}) {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims?.sub ?? null
  let notifications: NotificationItem[] = []
  if (userId) {
    const { data } = await supabase
      .from("notifications")
      .select("id, title, body, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(10)
    notifications = data ?? []
  }
  const phone = typeof claims?.claims?.phone === "string" && claims.claims.phone ? `+${claims.claims.phone.replace(/^\+/, "")}` : null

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
              className={`inline-flex min-h-11 items-center text-sm font-medium leading-5 ${
                link.label === active ? "text-orange-600" : "text-slate-600"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {userId ? (
          <div className="flex items-center gap-3">
            <NotificationBell userId={userId} initial={notifications} />
            <div className="hidden lg:block">
              <AccountMenu phone={phone} />
            </div>
          </div>
        ) : hideSignIn ? null : (
          <Link
            href="/sign-in"
            className="hidden rounded-full border border-orange-600 px-5 py-2 text-sm font-semibold text-orange-600 lg:inline-block"
          >
            Sign in
          </Link>
        )}
        <MobileMenu links={NAV_LINKS} signedIn={Boolean(userId)} hideSignIn={hideSignIn} />
      </div>
    </header>
  )
}
