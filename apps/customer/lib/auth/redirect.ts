const SAME_SITE = "https://same-site.invalid"

/**
 * Only allow same-site relative redirects. Blocks open redirects like //evil.com, /\evil.com and /<tab>/evil.com
 * (browsers drop tabs and newlines from URLs, so "/\t/evil.com" would become "//evil.com"), by resolving the value
 * the way a browser does and checking it stays on this site. The value is returned as given, never the normalised
 * form: normalising "/..//x" gives "//x", which a browser reads as another site.
 */
export function safeNext(value: string | null | undefined, fallback = "/order/property-type"): string {
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (!value || !value.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback
  let url: URL
  try {
    url = new URL(value, SAME_SITE)
  } catch {
    return fallback
  }
  if (url.origin !== SAME_SITE || url.pathname.startsWith("/sign-in")) return fallback
  return value
}

export function signInUrl(next: string) {
  return `/sign-in?next=${encodeURIComponent(next)}`
}
