import "server-only"
import type { Me } from "../auth/consultant"
import { dayKey } from "../format"
import { log } from "../logger"
import { createClient } from "../supabase/server"
import { listConsultations } from "./consultations"

export type MonthEarning = { key: string; label: string; earnedPaise: number; completed: number }
export type Payout = { id: string; month: string; amountPaise: number; status: string; paidAt: string | null }

const keyOf = (y: number, m0: number) => `${y}-${String(m0 + 1).padStart(2, "0")}`
export const labelOf = (key: string, long = true) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-US", { month: long ? "long" : "short", ...(long && { year: "numeric" }), timeZone: "UTC" })

/** Months ending at `selected`, oldest first. */
export function monthsEnding(selected: string, count: number): string[] {
  const [y, m] = selected.split("-").map(Number) as [number, number]
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1))
    return keyOf(d.getUTCFullYear(), d.getUTCMonth())
  })
}

/**
 * Earnings = fees of completed sessions x the consultant's payout share (admin-set, `payout_share_bp`).
 * Payout rows (what was actually paid out) come from `consultant_payouts`.
 */
export async function getEarnings(me: Me, selected: string) {
  const supabase = await createClient()
  const [all, share, payouts] = await Promise.all([
    listConsultations(me),
    supabase.from("consultants").select("payout_share_bp").eq("id", me.consultantId).single(),
    supabase.from("consultant_payouts").select("id, period_month, amount_paise, status, paid_at").eq("consultant_id", me.consultantId).order("period_month", { ascending: false }).limit(4),
  ])
  if (share.error) log.error("earnings", "share lookup failed", { consultantId: me.consultantId }, share.error)
  if (payouts.error) log.error("earnings", "payouts lookup failed", { consultantId: me.consultantId }, payouts.error)
  const bp = share.data?.payout_share_bp ?? 10000

  const done = all.filter((c) => c.status === "completed")
  const sum = (key: string) => done.filter((c) => dayKey(c.startsAt).startsWith(key)).reduce((n, c) => n + Math.floor((c.feePaise * bp) / 10000), 0)
  const count = (key: string) => done.filter((c) => dayKey(c.startsAt).startsWith(key)).length

  const chart: MonthEarning[] = monthsEnding(selected, 6).map((key) => ({ key, label: labelOf(key, false), earnedPaise: sum(key), completed: count(key) }))
  const prev = monthsEnding(selected, 2)[0]!
  const totalPaise = done.reduce((n, c) => n + Math.floor((c.feePaise * bp) / 10000), 0)
  const payoutRows: Payout[] = (payouts.data ?? []).map((p) => ({
    id: p.id,
    month: p.period_month.slice(0, 7),
    amountPaise: p.amount_paise,
    status: p.status,
    paidAt: p.paid_at,
  }))
  return { chart, thisPaise: sum(selected), prevPaise: sum(prev), totalPaise, completed: count(selected), payouts: payoutRows }
}
