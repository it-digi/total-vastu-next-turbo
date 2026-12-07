import { createClient } from "../../lib/supabase/client"
import type { CompassReading, CompassSlot } from "./order-context"
import { detectCompassHeading, parseCompassResponse, toCardinal } from "./upload-utils"

/** Read the photo (or take the typed degrees) and store it. `confirm` runs before a write that can't be undone. */
export async function saveCompass(
  orderId: string,
  slot: CompassSlot,
  input: File | number,
  confirm?: (reading: CompassReading) => boolean,
): Promise<{ reading?: CompassReading; error?: string }> {
  const detection =
    typeof input === "number"
      ? parseCompassResponse({ heading_deg: input, cardinal: toCardinal(input) })
      : await detectCompassHeading(input)
  if (detection.error || detection.deg === undefined) {
    return { error: detection.error ?? "Failed to read compass direction." }
  }
  const reading = { deg: detection.deg, cardinal: detection.cardinal ?? "" }
  if (confirm && !confirm(reading)) return {}

  const { error } = await createClient().rpc("save_compass_heading", {
    p_order: orderId,
    p_slot: slot,
    p_deg: reading.deg,
    p_cardinal: reading.cardinal,
  })
  if (error) return { error: "Failed to save compass reading to order. Please try again." }
  return { reading }
}
