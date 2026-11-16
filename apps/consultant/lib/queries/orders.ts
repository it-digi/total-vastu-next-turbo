import "server-only"
import type { Me } from "../auth/consultant"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"

/**
 * Orders this consultant works on: assigned to them by an admin, or attached to one of their bookings.
 * Mirrors `public.is_order_consultant()` in SQL. Server-side reads below are always filtered through this.
 */
export async function myOrderIds(me: Me): Promise<string[]> {
  const admin = createAdminClient()
  const [a, b] = await Promise.all([
    admin.from("order_assignments").select("order_id").eq("user_id", me.userId).eq("role", "consultant"),
    admin.from("bookings").select("order_id").eq("consultant_id", me.consultantId).in("status", ["confirmed", "completed"]).not("order_id", "is", null),
  ])
  if (a.error) log.error("orders", "assignments lookup failed", { consultantId: me.consultantId }, a.error)
  if (b.error) log.error("orders", "bookings lookup failed", { consultantId: me.consultantId }, b.error)
  return [...new Set([...(a.data ?? []).map((r) => r.order_id), ...(b.data ?? []).map((r) => r.order_id!)])]
}
