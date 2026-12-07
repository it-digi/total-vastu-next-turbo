"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Bell } from "lucide-react"
import { useDismiss } from "./dropdown-details"
import { createClient } from "../lib/supabase/client"
import { authorizeRealtime } from "../lib/supabase/realtime"

export type NotificationItem = {
  id: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

export function NotificationBell({ userId, initial }: { userId: string; initial: NotificationItem[] }) {
  const router = useRouter()
  const [items, setItems] = useState(initial)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(rootRef, open, close)
  const unread = items.filter((n) => !n.read_at).length

  // Live feed: new rows for this user arrive over Realtime (RLS-filtered server-side).
  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | undefined
    void authorizeRealtime(supabase).then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`notifications:${userId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          (payload) => setItems((prev) => [payload.new as NotificationItem, ...prev].slice(0, 10)),
        )
        .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [userId])

  async function markRead(ids: string[]) {
    if (ids.length === 0) return
    setItems((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read_at: new Date().toISOString() } : n)))
    await createClient().from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids)
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={unread ? `${unread} unread notifications` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative flex size-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-orange-600 text-[11px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-2xl border border-[#ebe5df] bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-[#f1ece6] px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                className="text-xs font-medium text-orange-600"
                onClick={() => markRead(items.filter((n) => !n.read_at).map((n) => n.id))}
              >
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">You&apos;re all caught up.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    void markRead([n.id])
                    setOpen(false)
                    if (n.link) router.push(n.link)
                  }}
                  className={`block w-full border-b border-[#f6f2ec] px-4 py-3 text-left last:border-0 ${
                    n.read_at ? "" : "bg-orange-50/50"
                  }`}
                >
                  <span className="block text-sm font-medium text-slate-900">{n.title}</span>
                  {n.body && <span className="mt-0.5 block text-xs text-slate-600">{n.body}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
