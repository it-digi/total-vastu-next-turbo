export const SLOTS = [
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "02:00 PM",
  "03:00 PM",
  "04:00 PM",
  "06:00 PM",
  "07:00 PM",
  "08:00 PM",
]

export function toIso(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

export function parseSlot(iso: string, slot: string): Date | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const time = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(slot)
  if (!day || !time) return null
  let hours = Number(time[1]) % 12
  if (time[3] === "PM") hours += 12
  return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), hours, Number(time[2]))
}

export const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })

export const fmtTime = (d: Date) =>
  d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })

export function buildIcs(title: string, start: Date, mins: number) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
  const end = new Date(start.getTime() + mins * 60_000)
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Total Vastu//EN",
    "BEGIN:VEVENT",
    `UID:${stamp(start)}@totalvastu`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${title}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n")
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`
}
