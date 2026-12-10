import { timingSafeEqual } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"
import { getSmsProvider } from "../../../../lib/notifications/sms"
import { log } from "../../../../lib/logger"
import { createAdminClient } from "../../../../lib/supabase/admin"

export const dynamic = "force-dynamic"

function authorised(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = request.headers.get("authorization") ?? ""
  const expected = `Bearer ${secret}`
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Notification outbox worker. Call it every minute from a scheduler (Vercel Cron, Supabase cron
 * via pg_net, GitHub Actions ...) with `Authorization: Bearer $CRON_SECRET`.
 *
 * Safe to run concurrently: claim_notification_deliveries uses FOR UPDATE SKIP LOCKED, and failed
 * sends are retried with exponential backoff by complete_notification_delivery.
 */
export async function GET(request: NextRequest) {
  if (!authorised(request)) return new NextResponse("Unauthorized", { status: 401 })

  let sms
  try {
    sms = getSmsProvider()
  } catch (e) {
    log.error("cron.notifications", "sms provider not configured", undefined, e)
    return NextResponse.json({ error: "sms_not_configured" }, { status: 503 })
  }

  const db = createAdminClient()
  const { data: batch, error } = await db.rpc("claim_notification_deliveries", { p_channel: "sms", p_limit: 50 })
  if (error) {
    log.error("cron.notifications", "claim failed", undefined, error)
    return NextResponse.json({ error: "claim_failed" }, { status: 500 })
  }

  let sent = 0
  let failed = 0
  for (const d of batch ?? []) {
    let ok = false
    let reason: string | undefined
    try {
      if (!d.phone) throw new Error("no_phone")
      await sms.send(d.phone, d.body ? `${d.title}: ${d.body}` : d.title)
      ok = true
    } catch (e) {
      reason = e instanceof Error ? e.message : "send_failed"
      log.warn("cron.notifications", "delivery failed, will retry", { deliveryId: d.delivery_id }, e)
    }
    await db.rpc("complete_notification_delivery", { p_id: d.delivery_id, p_ok: ok, p_error: reason })
    if (ok) sent++
    else failed++
  }
  log.info("cron.notifications", "run complete", { claimed: batch?.length ?? 0, sent, failed })
  return NextResponse.json({ claimed: batch?.length ?? 0, sent, failed })
}
