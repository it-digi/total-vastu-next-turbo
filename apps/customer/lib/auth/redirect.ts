/** Only allow same-site relative redirects (blocks open redirects like //evil.com or /\evil.com). */
export function safeNext(value: string | null | undefined, fallback = "/order/property-type"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback
  if (value.startsWith("/sign-in")) return fallback
  return value
}

export function signInUrl(next: string) {
  return `/sign-in?next=${encodeURIComponent(next)}`
}
