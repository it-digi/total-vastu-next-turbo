"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireSession } from "../../lib/auth/user"
import { friendlyError } from "../../lib/errors"
import { getPaymentProvider } from "../../lib/payments/provider"
import { log, fail } from "../../lib/logger"
import { createAdminClient } from "../../lib/supabase/admin"
import { createClient } from "../../lib/supabase/server"

const input = z.object({
  purpose: z.enum(["report_order", "consultation"]),
  ref: z.uuid(),
  coupon: z.string().trim().max(32).optional(),
  method: z.enum(["upi", "card", "netbanking"]).default("upi"),
})

export type Quote = { basePaise: number; discountPaise: number; totalPaise: number }

export async function quoteCheckout(raw: unknown): Promise<{ quote?: Quote; error?: string }> {
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { error: "Invalid request." }
  const { purpose, ref, coupon } = parsed.data
  await requireSession()

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("quote_checkout", { p_purpose: purpose, p_ref: ref, p_coupon: coupon || undefined })
  if (error || !data?.[0]) return { error: fail("quoteCheckout", error ?? "no quote returned") }
  const q = data[0]
  return { quote: { basePaise: q.base_paise, discountPaise: q.discount_paise, totalPaise: q.total_paise } }
}

/**
 * Price + charge. The amount is computed in SQL from server-side settings (never from the client),
 * the provider captures it, and `mark_payment_paid` (service role only) flips the order/booking.
 */
export async function payNow(raw: unknown): Promise<{ ok?: true; paymentId?: string; error?: string }> {
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { error: "Invalid request." }
  const { purpose, ref, coupon, method } = parsed.data
  await requireSession()

  const supabase = await createClient()
  const { data: payment, error } = await supabase.rpc("create_payment", {
    p_purpose: purpose,
    p_ref: ref,
    p_coupon: coupon || undefined,
    p_method: method,
  })
  if (error || !payment) return { error: fail("payNow", error ?? "no payment returned") }

  const admin = createAdminClient()
  try {
    const provider = getPaymentProvider()
    const result = await provider.capture({ id: payment.id, amountPaise: payment.amount_paise, method })
    const { error: capErr } = await admin.rpc("mark_payment_paid", {
      p_payment: payment.id,
      p_provider_payment_id: result.providerPaymentId,
      p_method: method,
      p_raw: result.raw,
    })
    if (capErr) throw capErr
  } catch (e) {
    log.error("payNow", "capture failed", { paymentId: payment.id }, e)
    await admin.rpc("mark_payment_failed", { p_payment: payment.id, p_reason: e instanceof Error ? e.message : "capture_failed" })
    return { error: friendlyError(e instanceof Error ? e.message : undefined, "Payment failed. You have not been charged.") }
  }

  revalidatePath("/reports")
  return { ok: true, paymentId: payment.id }
}
