export const TIMEZONE = "Asia/Kolkata"

const tz = (d: Date | string, locale: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(d).toLocaleString(locale, { timeZone: TIMEZONE, ...opts })

/** "02:00 PM" (zero-padded, as in the designs). */
export const fmtTime = (d: Date | string) => tz(d, "en-US", { hour: "2-digit", minute: "2-digit", hour12: true })
/** "12 Apr, 11:00 AM" */
export const fmtDayTime = (d: Date | string) => `${tz(d, "en-GB", { day: "numeric", month: "short" })}, ${fmtTime(d)}`
/** "Friday, 12 Apr 2024" */
export const fmtLongDate = (d: Date | string) => tz(d, "en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric" })
/** "2026-11-16", the calendar day in IST (sortable, comparable). */
export const dayKey = (d: Date | string) => tz(d, "en-CA", { year: "numeric", month: "2-digit", day: "2-digit" })
/** Whole calendar days from `from` to `to` in IST. */
export const daysBetween = (from: Date | string, to: Date | string) =>
  Math.round((Date.parse(dayKey(to)) - Date.parse(dayKey(from))) / 86_400_000)

export const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`

export function greeting(d = new Date()) {
  const h = Number(tz(d, "en-GB", { hour: "2-digit", hour12: false }))
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "C"

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "2 min ago", "1 hour ago", "3 days ago" */
export function timeAgo(d: Date | string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(String(d))) / 1000))
  if (s < 60) return "just now"
  const units: [number, string][] = [[60, "min"], [3600, "hour"], [86400, "day"]]
  const [div, name] = s < 3600 ? units[0]! : s < 86400 ? units[1]! : units[2]!
  const n = Math.floor(s / div)
  return `${n} ${name}${n === 1 ? "" : "s"} ago`
}
