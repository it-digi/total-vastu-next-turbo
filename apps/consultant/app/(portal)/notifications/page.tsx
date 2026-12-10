import Link from "next/link"
import { Bell, CalendarDays, ChevronRight, IndianRupee, MessageSquare, Settings, type LucideIcon } from "lucide-react"
import { requireConsultant } from "../../../lib/auth/consultant"
import { timeAgo } from "../../../lib/format"
import { createAdminClient } from "../../../lib/supabase/admin"
import { createClient } from "../../../lib/supabase/server"
import { markAllRead } from "./actions"

export const dynamic = "force-dynamic"

type Group = "consultations" | "payments" | "messages" | "system"

const TABS: { id: "all" | Group; label: string }[] = [
  { id: "all", label: "All" },
  { id: "consultations", label: "Consultations" },
  { id: "payments", label: "Payments" },
  { id: "messages", label: "Messages" },
  { id: "system", label: "System" },
]

const groupOf = (kind: string): Group =>
  kind.startsWith("booking") ? "consultations" : kind.startsWith("payment") || kind.startsWith("refund") ? "payments" : kind.startsWith("question") ? "messages" : "system"

const ICON: Record<Group, { icon: LucideIcon; tint: string }> = {
  consultations: { icon: CalendarDays, tint: "bg-orange-50 text-orange-600" },
  payments: { icon: IndianRupee, tint: "bg-emerald-50 text-emerald-600" },
  messages: { icon: MessageSquare, tint: "bg-teal-50 text-teal-600" },
  system: { icon: Settings, tint: "bg-blue-50 text-blue-600" },
}

/** Where a notification leads inside this portal (the `link` column points at the customer site). */
function target(n: { kind: string; data: unknown }, orderByReport: Map<string, string>): string | null {
  const d = (n.data ?? {}) as { booking_id?: string; report_id?: string }
  if (n.kind.startsWith("booking") && d.booking_id) return `/consultations/${d.booking_id}`
  const order = d.report_id && orderByReport.get(d.report_id)
  return n.kind.startsWith("question") && order ? `/messages/${order}` : null
}

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireConsultant("/notifications")
  const { tab } = await searchParams
  const active = TABS.find((t) => t.id === tab)?.id ?? "all"
  const { data, error } = await (await createClient())
    .from("notifications")
    .select("id, kind, title, body, data, read_at, created_at")
    .eq("user_id", me.userId)
    .order("created_at", { ascending: false })
    .limit(100)
  const all = error ? [] : (data ?? [])
  const rows = all.filter((n) => active === "all" || groupOf(n.kind) === active)
  // question notifications carry a report id; the thread page is keyed by order id
  const reportIds = [...new Set(rows.map((n) => (n.data as { report_id?: string } | null)?.report_id).filter((x): x is string => !!x))]
  const { data: reps } = reportIds.length ? await createAdminClient().from("reports").select("id, order_id").in("id", reportIds) : { data: [] }
  const orderByReport = new Map((reps ?? []).map((r) => [r.id, r.order_id]))
  const unread = all.filter((n) => !n.read_at).length

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-bold leading-10 tracking-tight">Notifications</h1>
          <p className="mt-1 text-[15px] text-slate-500">Stay updated on your consultations and activities.</p>
        </div>
        {unread > 0 && (
          <form action={markAllRead}>
            <button type="submit" className="h-10 rounded-lg border border-[#ebe5df] bg-white px-4 text-sm font-medium">
              Mark all as read ({unread})
            </button>
          </form>
        )}
      </div>

      <div role="tablist" aria-label="Filter notifications" className="mt-6 flex gap-6 overflow-x-auto border-b border-[#ebe5df]">
        {TABS.map((t) => (
          <Link
            key={t.id}
            role="tab"
            aria-selected={t.id === active}
            href={t.id === "all" ? "/notifications" : `/notifications?tab=${t.id}`}
            className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-medium ${t.id === active ? "border-orange-600 text-orange-600" : "border-transparent text-slate-600"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[#ebe5df] bg-white p-10 text-center text-sm text-slate-500">
          <Bell className="mx-auto mb-2 size-6 text-slate-300" aria-hidden />
          You&apos;re all caught up.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-[#ebe5df] overflow-hidden rounded-2xl border border-[#ebe5df] bg-white">
          {rows.map((n) => {
            const { icon: Icon, tint } = ICON[groupOf(n.kind)]
            const href = target(n, orderByReport)
            const inner = (
              <>
                <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tint}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate ${n.read_at ? "font-medium" : "font-semibold"}`}>
                    {n.title}
                    {!n.read_at && <span className="ml-2 inline-block size-2 rounded-full bg-orange-600 align-middle" aria-label="Unread" />}
                  </p>
                  {n.body && <p className="truncate text-sm text-slate-500">{n.body}</p>}
                </div>
                <span className="shrink-0 text-xs text-slate-400">{timeAgo(n.created_at)}</span>
                {href && <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />}
              </>
            )
            return (
              <li key={n.id}>
                {href ? (
                  <Link href={href} className="flex items-center gap-4 px-6 py-4 hover:bg-orange-50/40">
                    {inner}
                  </Link>
                ) : (
                  <div className="flex items-center gap-4 px-6 py-4">{inner}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
