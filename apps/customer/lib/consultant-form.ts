import "server-only"
import { createHash, timingSafeEqual } from "node:crypto"

/**
 * Optional access key for /consultant_form. When CONSULTANT_FORM_KEY is set, the page and its action only work with
 * the link `/consultant_form?key=<value>`; anyone else gets a 404. Unset: the (unlisted, noindex) page is open.
 */
export function formKeyOk(given: string | undefined | null) {
  const expected = process.env.CONSULTANT_FORM_KEY
  if (!expected) return true
  const a = createHash("sha256").update(String(given ?? "")).digest()
  const b = createHash("sha256").update(expected).digest()
  return timingSafeEqual(a, b)
}
