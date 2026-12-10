import { goToSignIn } from "../../lib/auth/expired"
import { createClient } from "../../lib/supabase/client"
import type { CompassReading, CompassSlot } from "./order-context"
import { detectCompassHeading, parseCompassResponse, toCardinal } from "./upload-utils"

/** Read the photo, or take the typed degrees. Stores nothing. */
export async function readCompass(input: File | number): Promise<{ reading?: CompassReading; error?: string }> {
  const detection =
    typeof input === "number"
      ? parseCompassResponse({ heading_deg: input, cardinal: toCardinal(input) })
      : await detectCompassHeading(input)
  if (detection.error || detection.deg === undefined) {
    return { error: detection.error ?? "Failed to read compass direction." }
  }
  return { reading: { deg: detection.deg, cardinal: detection.cardinal ?? "" } }
}

export async function storeCompass(orderId: string, slot: CompassSlot, reading: CompassReading): Promise<{ error?: string }> {
  const { error } = await createClient().rpc("save_compass_heading", {
    p_order: orderId,
    p_slot: slot,
    p_deg: reading.deg,
    p_cardinal: reading.cardinal,
  })
  if (error?.code === "42501") await goToSignIn() // anonymous callers may not run it
  return error ? { error: "Failed to save compass reading to order. Please try again." } : {}
}
