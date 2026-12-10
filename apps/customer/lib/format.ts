import { TIMEZONE } from "./data"

const date = (d: Date | string, opts: Intl.DateTimeFormatOptions) =>
  new Date(d).toLocaleDateString("en-GB", { timeZone: TIMEZONE, ...opts })

export const fmtLongDate = (d: Date | string) => date(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
export const fmtShortDate = (d: Date | string) => date(d, { day: "numeric", month: "short", year: "numeric" })
export const fmtTime = (d: Date | string) =>
  new Date(d).toLocaleTimeString("en-US", { timeZone: TIMEZONE, hour: "numeric", minute: "2-digit", hour12: true })
export const fmtDateTime = (d: Date | string) => `${fmtShortDate(d)}, ${fmtTime(d)}`
