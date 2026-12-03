"use server"

import { z } from "zod"
import { CITIES, CITY_STATE } from "../../lib/data"
import { fail } from "../../lib/logger"
import { createClient } from "../../lib/supabase/server"

const details = z.object({
  propertyType: z.enum(["residential", "industrial"]),
  propertyName: z.string().trim().min(1, "Enter a property name").max(120, "Property name is too long"),
  city: z.enum(CITIES as [string, ...string[]]),
})

/**
 * Create the customer's draft order, or update the one they are still editing. A single SQL function
 * (`save_order_draft`) owns this: it upserts the property, resolves the product for the property
 * type, and serializes double submits, so nothing about it is trusted from the client.
 */
export async function saveOrderDetails(raw: unknown): Promise<{ orderId?: string; error?: string }> {
  const parsed = details.safeParse(raw)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the details." }
  const { propertyType, propertyName, city } = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("save_order_draft", {
    p_property_type: propertyType,
    p_name: propertyName,
    p_city: city,
    p_state: CITY_STATE[city] ?? undefined,
  })
  if (error || !data) return { error: fail("saveOrderDetails", error ?? "no order returned") }
  return { orderId: data.id }
}
