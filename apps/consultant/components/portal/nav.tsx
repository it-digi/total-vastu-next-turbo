"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Bell, CalendarDays, FileText, IndianRupee, LayoutGrid, MessageSquare, User, Users, type LucideIcon } from "lucide-react"

type Item = { label: string; href?: string; icon: LucideIcon; badge?: "messages" | "notifications" }

// Items without an href are designed but not built yet: shown disabled instead of linking to a 404.
const MAIN: Item[] = [
  { label: "Dashboard", href: "/", icon: LayoutGrid },
  { label: "Consultations", href: "/consultations", icon: Users },
  { label: "Schedule", href: "/schedule", icon: CalendarDays },
  { label: "Reports", href: "/reports", icon: FileText },
  { label: "Earnings", href: "/earnings", icon: IndianRupee },
  { label: "Profile", href: "/profile", icon: User },
]
const SECONDARY: Item[] = [
  { label: "Messages", href: "/messages", icon: MessageSquare, badge: "messages" },
  { label: "Notifications", href: "/notifications", icon: Bell, badge: "notifications" },
]

function Row({ item, active, count }: { item: Item; active: boolean; count: number }) {
  const Icon = item.icon
  const cls = "flex h-10 items-center gap-3 rounded-xl px-3.5 text-[15px] font-medium"
  if (!item.href)
    return (
      <span aria-disabled className={`${cls} cursor-not-allowed text-slate-400`} title="Coming soon">
        <Icon className="size-[18px]" aria-hidden /> {item.label}
      </span>
    )
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${cls} ${active ? "bg-orange-50 text-orange-600" : "text-slate-700 hover:bg-orange-50/60"}`}
    >
      <Icon className="size-[18px]" aria-hidden /> {item.label}
      {count > 0 && (
        <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-semibold text-white">{count > 99 ? "99+" : count}</span>
      )}
    </Link>
  )
}

export function Nav({ badges }: { badges: Record<"messages" | "notifications", number> }) {
  const path = usePathname()
  const isActive = (href?: string) => !!href && (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`))
  return (
    <nav className="flex flex-1 flex-col justify-between gap-6">
      <ul className="flex flex-col gap-1">
        {MAIN.map((i) => (
          <li key={i.label}>
            <Row item={i} active={isActive(i.href)} count={0} />
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-1">
        {SECONDARY.map((i) => (
          <li key={i.label}>
            <Row item={i} active={isActive(i.href)} count={i.badge ? badges[i.badge] : 0} />
          </li>
        ))}
      </ul>
    </nav>
  )
}
