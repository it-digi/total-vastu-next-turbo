const TZ = "Asia/Kolkata"

export const inr = (paise: number | null) => (paise == null ? "—" : `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`)
export const fmtDateTime = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-GB", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }) : "—"

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  awaiting_payment: "Awaiting payment",
  paid: "Paid",
  data_verification: "Data verification",
  report_preparation: "Report preparation",
  in_review: "In review",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
}
