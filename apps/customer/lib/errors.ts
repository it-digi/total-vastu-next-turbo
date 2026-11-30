/** Maps database / RPC error codes (raised by our SQL functions) to customer-facing copy. */
const MESSAGES: Record<string, string> = {
  not_authenticated: "Please sign in to continue.",
  order_incomplete: "Please upload your floor plan and record all three compass directions before paying.",
  order_not_payable: "This order can no longer be paid. Please start a new request.",
  booking_not_payable: "Your slot hold has expired. Please choose a time again.",
  coupon_invalid: "That coupon code isn't valid for this purchase.",
  slot_taken: "Sorry, that slot was just booked. Please pick another time.",
  slot_not_offered: "That time isn't available. Please pick another slot.",
  slot_out_of_range: "That time is no longer bookable. Please pick another slot.",
  too_many_holds: "You have several unpaid bookings. Please complete or wait for them to expire first.",
  free_question_limit_reached: "You've used your free follow-up question for this report.",
  floor_plan_limit: "You can upload up to 5 floor plan files.",
  too_late_to_cancel: "This session starts too soon to cancel online. Please contact support.",
  product_unavailable: "We can't take reports for that property type yet.",
  property_locked: "This property is part of a submitted order and can no longer be edited.",
  order_locked: "This order has already been submitted and can no longer be changed.",
  booking_not_reviewable: "You can review a session once it has been completed.",
  already_reviewed: "You've already reviewed this session.",
  account_has_active_work: "You still have a report in progress or an upcoming consultation. You can delete your account once those are finished.",
  payments_not_configured: "Online payments aren't available yet. Please try again later.",
}

/** True when `raw` carries one of our deliberate error codes (an expected rejection, not a fault). */
export function isKnownError(raw: string | undefined | null): boolean {
  return !!raw && Object.keys(MESSAGES).some((code) => raw.includes(code))
}

export function friendlyError(raw: string | undefined | null, fallback = "Something went wrong. Please try again."): string {
  if (!raw) return fallback
  for (const [code, text] of Object.entries(MESSAGES)) if (raw.includes(code)) return text
  return fallback
}
