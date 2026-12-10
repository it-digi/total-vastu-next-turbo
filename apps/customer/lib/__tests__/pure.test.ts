import { buildIcs, dateKey, toIso } from "../booking"
import { CITIES, CITY_STATE, DEFAULT_CITY, compactCount, inr, inrFromPaise } from "../data"
import { friendlyError, isKnownError } from "../errors"
import { fmtDateTime, fmtLongDate, fmtShortDate, fmtTime } from "../format"
import { safeNext, signInUrl } from "../auth/redirect"
import { maskPhone, toE164 } from "../auth/phone"
import { isUuid } from "../uuid"

describe("data", () => {
  it("formats rupees with Indian grouping", () => {
    expect(inr(1234567)).toBe("₹12,34,567")
    expect(inrFromPaise(299900)).toBe("₹2,999")
    expect(inrFromPaise(150)).toBe("₹1.5")
  })
  it.each([[0, "0"], [999, "999"], [1000, "1K+"], [1250, "1.2K+"], [10000, "10K+"]])("compactCount(%p) = %p", (n, out) => {
    expect(compactCount(n)).toBe(out)
  })
  it("every city has a state and the default city is offered", () => {
    expect(CITIES).toContain(DEFAULT_CITY)
    for (const c of CITIES) expect(CITY_STATE[c]).toBeTruthy()
  })
})

describe("format (IST)", () => {
  const d = "2026-03-05T20:30:00Z" // 6 Mar 02:00 in IST
  it("uses the Asia/Kolkata calendar day", () => {
    expect(fmtShortDate(d)).toBe("6 Mar 2026")
    expect(fmtLongDate(d)).toBe("Fri, 6 Mar 2026")
    expect(fmtTime(d)).toBe("2:00 AM")
    expect(fmtDateTime(d)).toBe("6 Mar 2026, 2:00 AM")
  })
})

describe("booking helpers", () => {
  it("dateKey is the IST date, not the UTC date", () => {
    expect(dateKey("2026-03-05T20:30:00Z")).toBe("2026-03-06")
    expect(dateKey(new Date("2026-03-05T10:00:00Z"))).toBe("2026-03-05")
  })
  it("toIso pads month (0-based) and day", () => {
    expect(toIso(2026, 0, 5)).toBe("2026-01-05")
    expect(toIso(2026, 11, 31)).toBe("2026-12-31")
  })
  it("buildIcs makes a one-event calendar with a clean summary", () => {
    const url = buildIcs("abc", "Vastu, session;\nnow", new Date("2026-03-05T10:00:00Z"), 45)
    const ics = decodeURIComponent(url.split(",").slice(1).join(","))
    expect(url.startsWith("data:text/calendar")).toBe(true)
    expect(ics).toContain("UID:abc@totalvastu")
    expect(ics).toContain("DTSTART:20260305T100000Z")
    expect(ics).toContain("DTEND:20260305T104500Z")
    expect(ics).toContain("SUMMARY:Vastu  session  now")
  })
})

describe("errors", () => {
  it("maps our SQL error codes to customer copy", () => {
    expect(friendlyError("ERROR: slot_taken (23505)")).toMatch(/just booked/)
    expect(friendlyError("order_incomplete")).toMatch(/upload your floor plan/)
  })
  it("falls back for unknown or missing errors", () => {
    expect(friendlyError("boom")).toBe("Something went wrong. Please try again.")
    expect(friendlyError(undefined, "custom")).toBe("custom")
    expect(friendlyError(null)).toBe("Something went wrong. Please try again.")
  })
  it("recognises deliberate rejections", () => {
    expect(isKnownError("coupon_invalid")).toBe(true)
    expect(isKnownError("connection reset")).toBe(false)
    expect(isKnownError(undefined)).toBe(false)
  })
})

describe("auth helpers", () => {
  it.each([
    ["98765 43210", "+919876543210"],
    ["+91 98765-43210", "+919876543210"],
    ["09876543210", "+919876543210"],
    ["919876543210", "+919876543210"],
  ])("toE164(%p)", (input, out) => expect(toE164(input)).toBe(out))
  it.each(["12345", "5876543210", "98765432101", "", "abc"])("toE164 rejects %p", (input) => expect(toE164(input)).toBeNull())
  it("maskPhone keeps only the last three digits", () => expect(maskPhone("+919876543210")).toBe("+91 •••••-••210"))

  it("safeNext allows only same-site paths and never loops to sign-in", () => {
    expect(safeNext("/reports?x=1")).toBe("/reports?x=1")
    for (const bad of [null, undefined, "", "evil.com", "//evil.com", "/\\evil.com", "/sign-in", "/sign-in/verify"]) expect(safeNext(bad)).toBe("/order/property-type")
    expect(safeNext("//x", "/home")).toBe("/home")
  })
  it("safeNext blocks redirects hidden with control characters or dot segments", () => {
    for (const bad of ["/\t/evil.com", "/\n/evil.com", "/\r\n/evil.com", "/%09/../sign-in", "/a/../sign-in", "/\u0000/evil.com"])
      expect(safeNext(bad)).toBe("/order/property-type")
    expect(safeNext("/reports/1?tab=questions#top")).toBe("/reports/1?tab=questions#top")
    // Returned as given: the normalised "//x" would be read by a browser as another site.
    for (const v of ["/..//x", "/a/..//evil.com", "/ /x"]) expect(new URL(safeNext(v), "https://site.test").origin).toBe("https://site.test")
  })
  it("signInUrl encodes the return path", () => expect(signInUrl("/a?b=c d")).toBe("/sign-in?next=%2Fa%3Fb%3Dc%20d"))
})

describe("isUuid", () => {
  it("accepts uuids only", () => {
    expect(isUuid("00000000-0000-4000-8000-000000000000")).toBe(true)
    expect(isUuid("not-a-uuid")).toBe(false)
    expect(isUuid("")).toBe(false)
  })
})
