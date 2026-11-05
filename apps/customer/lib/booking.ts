import { TIMEZONE } from "./data"

export { fmtLongDate as fmtDate, fmtTime } from "./format"

/** Calendar date (YYYY-MM-DD) of an instant in the consultant/customer timezone (IST). */
export function dateKey(d: Date | string) {
  return new Date(d).toLocaleDateString("en-CA", { timeZone: TIMEZONE })
}

export function toIso(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

export function buildIcs(uid: string, title: string, start: Date, mins: number) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
  const end = new Date(start.getTime() + mins * 60_000)
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Total Vastu//EN",
    "BEGIN:VEVENT",
    `UID:${uid}@totalvastu`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${title.replace(/[\r\n,;]/g, " ")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n")
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`
}
