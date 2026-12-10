/** Paid, not yet delivered, and no location stored. Mirrors save_property_location. */
export function canAddLocation(order: { status: string; properties: { latitude: number | null } | null }) {
  return ["paid", "data_verification", "report_preparation", "in_review"].includes(order.status) && order.properties?.latitude === null
}
