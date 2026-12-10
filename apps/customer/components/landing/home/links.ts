/**
 * Where the "Get my solution" buttons go. Online ordering is paused on the landing page (it needs sign-in), so they
 * open a WhatsApp chat with the team instead. To turn online ordering back on, point this at "/order/property-type".
 */
export const SOLUTION_HREF =
  "https://wa.me/919309005400?text=" + encodeURIComponent("Hello Total Vastu, I would like a Vastu solution for my property.")
