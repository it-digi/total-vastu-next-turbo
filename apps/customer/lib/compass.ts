/** Paid, not yet delivered, and at least one direction missing. Mirrors save_compass_heading. */
export function canAddCompass(order: {
  status: string
  compass_entrance_deg: number | null
  compass_center_deg: number | null
  compass_last_wall_deg: number | null
}) {
  return (
    ["paid", "data_verification", "report_preparation", "in_review"].includes(order.status) &&
    [order.compass_entrance_deg, order.compass_center_deg, order.compass_last_wall_deg].includes(null)
  )
}
