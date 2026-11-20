import "server-only"
import type { Me } from "../auth/consultant"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"

/**
 * Orders this consultant may see: those attached to one of their paid (confirmed / completed) consultations.
 * Mirrors `public.is_order_consultant()` in SQL. Server-side reads below are always filtered through this.
 * Being assigned to an order by an admin does NOT grant access: a customer books the consultant to share a report.
 */
export async function myOrderIds(me: Me): Promise<string[]> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("bookings")
    .select("order_id")
    .eq("consultant_id", me.consultantId)
    .in("status", ["confirmed", "completed"])
    .not("order_id", "is", null)
  if (error) log.error("orders", "bookings lookup failed", { consultantId: me.consultantId }, error)
  return [...new Set((data ?? []).map((r) => r.order_id!))]
}
