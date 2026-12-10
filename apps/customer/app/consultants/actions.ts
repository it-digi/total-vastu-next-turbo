"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireSession } from "../../lib/auth/user"
import { fail } from "../../lib/logger"
import { createClient } from "../../lib/supabase/server"

const hold = z.object({ consultantId: z.uuid(), startsAt: z.iso.datetime({ offset: true }) })

/**
 * Take a time-boxed hold on a slot. All validation (offered slot, lead time, double booking, hold cap,
 * fee) happens inside the `create_booking` SQL function; nothing price- or availability-related is trusted
 * from the client.
 */
export async function holdSlot(raw: unknown): Promise<{ bookingId?: string; error?: string }> {
  const parsed = hold.safeParse(raw)
  if (!parsed.success) return { error: "Invalid slot." }
  await requireSession()

  const supabase = await createClient()
  // Attach the customer's most recent DELIVERED report: the consultant only ever sees a report through a paid booking.
  const { data: order } = await supabase
    .from("orders")
    .select("id")
    .eq("status", "delivered")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  const { data, error } = await supabase.rpc("create_booking", {
    p_consultant: parsed.data.consultantId,
    p_starts_at: parsed.data.startsAt,
    p_order: order?.id,
  })
  if (error || !data) return { error: fail("holdSlot", error ?? "no booking returned") }
  return { bookingId: data.id }
}

export async function cancelBooking(bookingId: string): Promise<{ ok?: true; error?: string }> {
  if (!z.uuid().safeParse(bookingId).success) return { error: "Invalid booking." }
  await requireSession()
  const supabase = await createClient()
  const { error } = await supabase.rpc("cancel_booking", { p_booking: bookingId })
  if (error) return { error: fail("cancelBooking", error) }
  revalidatePath("/reports")
  return { ok: true }
}
