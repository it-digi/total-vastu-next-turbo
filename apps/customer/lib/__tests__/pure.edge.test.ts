import { buildIcs, dateKey, toIso } from "../booking"
import { canAddCompass } from "../compass"
import { CITIES, CITY_STATE, compactCount, inr, inrFromPaise } from "../data"
import { friendlyError, isKnownError } from "../errors"
import { fmtDateTime, fmtLongDate, fmtShortDate, fmtTime } from "../format"
import { canAddLocation } from "../location"
import { maskPhone, toE164 } from "../auth/phone"
import { safeNext, signInUrl } from "../auth/redirect"
import { isUuid } from "../uuid"

/** Every code our SQL functions raise (see lib/errors.ts). */
const CODES = [
  "not_authenticated", "order_incomplete", "order_not_payable", "booking_not_payable", "coupon_invalid", "slot_taken",
  "slot_not_offered", "slot_out_of_range", "too_many_holds", "free_question_limit_reached", "floor_plan_limit",
  "too_late_to_cancel", "product_unavailable", "property_locked", "order_locked", "booking_not_reviewable",
  "already_reviewed", "account_has_active_work", "payments_not_configured",
]

describe("friendlyError / isKnownError edges", () => {
  it.each(CODES)("maps %s to its own, distinct copy", (code) => {
    const text = friendlyError(code)
    expect(text).not.toBe("Something went wrong. Please try again.")
    expect(isKnownError(code)).toBe(true)
    // each code must resolve to its own message, not a neighbour's (substring collisions, e.g. order_/booking_not_payable)
    const others = CODES.filter((c) => c !== code).map((c) => friendlyError(c))
    expect(others).not.toContain(text)
  })
  it.each(CODES)("finds %s buried in a Postgres error string", (code) => {
    const raw = `P0001: ${code} (DETAIL: row 42) CONTEXT: PL/pgSQL function create_booking line 9`
    expect(isKnownError(raw)).toBe(true)
    expect(friendlyError(raw)).toBe(friendlyError(code))
  })
  it.each([
    ["empty", ""],
    ["null", null],
    ["undefined", undefined],
    ["whitespace", "   "],
    ["unknown code", "teapot_overheated"],
    ["upper-cased code (matching is case sensitive)", "SLOT_TAKEN"],
    ["hyphenated code", "slot-taken"],
    ["space-separated code", "slot taken"],
    ["partial code", "slot_tak"],
    ["raw SQL leak", "duplicate key value violates unique constraint \"orders_pkey\""],
  ])("falls back to generic copy for %s and never echoes the raw text", (_n, raw) => {
    expect(isKnownError(raw as string)).toBe(false)
    const text = friendlyError(raw as string)
    expect(text).toBe("Something went wrong. Please try again.")
    if (raw) expect(text).not.toContain(raw as string)
  })
  it("uses the caller's fallback, including for empty input", () => {
    expect(friendlyError(undefined, "Payment failed.")).toBe("Payment failed.")
    expect(friendlyError("zzz", "Payment failed.")).toBe("Payment failed.")
    expect(friendlyError("zzz", "")).toBe("")
  })
  it("a message with two codes resolves deterministically (first declared code wins)", () => {
    expect(friendlyError("slot_taken then coupon_invalid")).toBe(friendlyError("coupon_invalid"))
  })
  it("a hostile message with HTML never produces HTML in the copy", () => {
    expect(friendlyError("<img src=x onerror=alert(1)>")).not.toMatch(/</)
  })
})

describe("toE164 edges", () => {
  it.each([
    ["9876543210", "+919876543210"],
    ["+91 98765 43210", "+919876543210"],
    ["+91-98765-43210", "+919876543210"],
    ["919876543210", "+919876543210"],
    ["09876543210", "+919876543210"],
    ["(987) 654-3210", "+919876543210"],
    ["  9876543210\n", "+919876543210"],
    ["6000000000", "+916000000000"],
    ["9999999999", "+919999999999"],
    // 10 digits that happen to begin with 91 or 0 are NOT a country code
    ["9198765432", "+919198765432"],
  ])("accepts %j -> %s", (input, out) => {
    expect(toE164(input)).toBe(out)
  })
  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
    ["5xxxxxxxxx (invalid leading digit)", "5876543210"],
    ["0000000000", "0000000000"],
    ["9 digits", "987654321"],
    ["11 digits no prefix", "98765432101"],
    ["12 digits not starting 91", "449876543210"],
    ["double country code", "+91919876543210"],
    ["00 international prefix", "00919876543210"],
    ["foreign +1 number", "+1 555 123 4567"],
    ["letters", "abcdefghij"],
    ["letters mixed in with enough digits", "98765abcde"],
    ["Arabic-Indic digits", "٩٨٧٦٥٤٣٢١٠"],
    ["fullwidth digits", "９８７６５４３２１０"],
    ["a huge string", "9".repeat(5000)],
  ])("rejects %s", (_n, input) => {
    expect(toE164(input)).toBeNull()
  })
  it.each([
    ["SQL injection", "9876543210'; DROP TABLE profiles;--"],
    ["emoji padding", "📞9876543210📞📞"],
    ["HTML", "<b>9876543210</b>"],
  ])("strips non-digits from %s so it can never be executed or echoed", (_n, input) => {
    expect(toE164(input)).toBe("+919876543210")
  })
  it("never returns something that is not +91 followed by 10 digits", () => {
    for (const s of ["+919876543210", "9876543210", "0 98765 43210", "x9x8x7x6x5x4x3x2x1x0"]) {
      const r = toE164(s)
      if (r) expect(r).toMatch(/^\+91[6-9]\d{9}$/)
    }
  })
})

describe("maskPhone edges", () => {
  it.each([
    ["+919876543210", "+91 •••••-••210"],
    ["919876543210", "+91 •••••-••210"],
    ["9876543210", "+91 •••••-••210"],
    ["+91 98765 43210", "+91 •••••-••210"],
  ])("masks %s", (input, out) => expect(maskPhone(input)).toBe(out))
  it("never reveals more than the last three digits", () => {
    const masked = maskPhone("+919876543210")
    expect(masked).not.toContain("9876")
    expect(masked.replace(/\D/g, "")).toBe("91210")
  })
  it("does not throw on empty or short input", () => {
    expect(() => maskPhone("")).not.toThrow()
    expect(() => maskPhone("12")).not.toThrow()
  })
})

describe("safeNext edges", () => {
  it.each([
    ["/reports", "/reports"],
    ["/reports/abc?x=1&y=2#frag", "/reports/abc?x=1&y=2#frag"],
    ["/order/property-type", "/order/property-type"],
    ["/%2Fevil.com", "/%2Fevil.com"], // percent-encoded slash stays a path segment
  ])("keeps the same-site path %s", (input, out) => expect(safeNext(input)).toBe(out))

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["empty", ""],
    ["no leading slash", "reports"],
    ["absolute https", "https://evil.com"],
    ["absolute http", "http://evil.com/reports"],
    ["protocol relative", "//evil.com"],
    ["triple slash", "///evil.com"],
    ["backslash trick", "/\\evil.com"],
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["sign-in (redirect loop)", "/sign-in"],
    ["sign-in with query (redirect loop)", "/sign-in?next=/reports"],
    ["sign-in subpath", "/sign-in/otp"],
  ])("falls back for %s", (_n, input) => {
    expect(safeNext(input as string)).toBe("/order/property-type")
  })
  it("uses a custom fallback", () => expect(safeNext("//x.com", "/home")).toBe("/home"))

  // BUG: lib/auth/redirect.ts:3 only checks the literal first two characters. WHATWG URL parsing (browsers, and
  // `new URL(path, base)` in proxy.ts:50) deletes TAB/LF/CR anywhere, so "/\t/evil.com" resolves to https://evil.com/.
  // Suggested fix: strip /[\t\n\r]/g first (or reject any control char) and/or resolve with `new URL(value, "http://x")`
  // then require `url.origin === "http://x"`.
  it.failing.each([["/\t/evil.com"], ["/\n/evil.com"], ["/\r/evil.com"], ["/\t\\evil.com"]])("does not allow the control-character open redirect %j", (value) => {
    const resolved = new URL(safeNext(value), "https://totalvastu.test")
    expect(resolved.origin).toBe("https://totalvastu.test")
  })

  it("every accepted value stays on this origin once resolved", () => {
    for (const v of ["/a", "/a/b?c=d", "/%2F/x", "/..//x", "/a\\b"]) {
      expect(new URL(safeNext(v), "https://totalvastu.test").origin).toBe("https://totalvastu.test")
    }
  })
})

describe("signInUrl edges", () => {
  it.each([
    ["/reports?a=1&b=2", "/sign-in?next=%2Freports%3Fa%3D1%26b%3D2"],
    ["/x#y", "/sign-in?next=%2Fx%23y"],
    ["", "/sign-in?next="],
    ["/ü", "/sign-in?next=%2F%C3%BC"],
  ])("encodes %j", (next, out) => expect(signInUrl(next)).toBe(out))
  it("round-trips through safeNext for any same-site path", () => {
    const path = "/reports/abc?tab=2&q=a b"
    const next = new URL(signInUrl(path), "http://x").searchParams.get("next")
    expect(safeNext(next)).toBe(path)
  })
  it("a value that tries to smuggle a second parameter stays inside next", () => {
    const u = new URL(signInUrl("/a&next=//evil.com"), "http://x")
    expect(u.searchParams.getAll("next")).toEqual(["/a&next=//evil.com"])
  })
})

describe("isUuid edges", () => {
  it.each([
    ["00000000-0000-4000-8000-000000000001", true],
    ["00000000-0000-0000-0000-000000000000", true],
    ["ABCDEF12-ABCD-ABCD-ABCD-ABCDEFABCDEF", true],
    ["abcdef12-abcd-abcd-abcd-abcdefabcdef", true],
    ["", false],
    ["not-a-uuid", false],
    ["00000000-0000-4000-8000-00000000000", false],
    ["00000000-0000-4000-8000-0000000000012", false],
    ["00000000000040008000000000000001", false],
    ["{00000000-0000-4000-8000-000000000001}", false],
    [" 00000000-0000-4000-8000-000000000001", false],
    ["00000000-0000-4000-8000-000000000001 ", false],
    ["00000000-0000-4000-8000-000000000001\n", false],
    ["00000000-0000-4000-8000-00000000000g", false],
    ["00000000-0000-4000-8000-000000000001' OR '1'='1", false],
    ["00000000-0000-4000-8000-000000000001/../../etc/passwd", false],
    ["../00000000-0000-4000-8000-000000000001", false],
    ["٠٠٠٠٠٠٠٠-٠٠٠٠-٤٠٠٠-٨٠٠٠-٠٠٠٠٠٠٠٠٠٠٠١", false],
  ])("isUuid(%j) = %s", (v, ok) => expect(isUuid(v)).toBe(ok))
  it("is safe to call with a long non-uuid string (no regex blow-up)", () => {
    const t = Date.now()
    expect(isUuid("a".repeat(100_000))).toBe(false)
    expect(Date.now() - t).toBeLessThan(500)
  })
})

describe("money formatting edges", () => {
  it.each([
    [0, "₹0"],
    [1, "₹1"],
    [999, "₹999"],
    [1000, "₹1,000"],
    [100000, "₹1,00,000"],
    [12345678, "₹1,23,45,678"],
    [-1500, "-₹1,500"],
    [0.5, "₹0.5"],
    [1234.567, "₹1,234.567"],
  ])("inr(%p) = %s", (n, out) => {
    // negative numbers: the minus sign may land before or after the symbol; only the digits are pinned
    expect(inr(n).replace("-₹", "₹-")).toBe(out.replace("-₹", "₹-"))
  })
  it.each([
    [0, "₹0"],
    [1, "₹0.01"],
    [99, "₹0.99"],
    [100, "₹1"],
    [149999, "₹1,499.99"],
    [299900, "₹2,999"],
    [0.4, "₹0"], // sub-paise amounts round to a whole paisa, never a fractional one
    [0.5, "₹0.01"],
    [1.5, "₹0.02"],
    [99.5, "₹1"],
    [10_000_000_00, "₹1,00,00,000"],
  ])("inrFromPaise(%p) = %s", (paise, out) => expect(inrFromPaise(paise)).toBe(out))
  it.each([[NaN], [Infinity], [-Infinity]])("inrFromPaise(%p) does not throw", (n) => {
    expect(() => inrFromPaise(n)).not.toThrow()
    expect(typeof inrFromPaise(n)).toBe("string")
  })
  it("GST-style maths in paise never produces a fractional paisa when shown", () => {
    // 18% GST on 299900 paise = 53982 exactly; on 10001 paise = 1800.18 -> shown rounded
    expect(inrFromPaise(299900 + 53982)).toBe("₹3,538.82")
    expect(inrFromPaise(10001 * 1.18)).toBe("₹118.01")
  })
})

describe("compactCount edges", () => {
  it.each([
    [0, "0"],
    [1, "1"],
    [999, "999"],
    [1000, "1K+"],
    [1099, "1K+"],
    [1100, "1.1K+"],
    [1999, "1.9K+"], // truncated, never rounded up past the real number
    [9999, "9.9K+"],
    [10000, "10K+"],
    [99999, "99.9K+"],
    [123456, "123.4K+"],
  ])("compactCount(%p) = %s", (n, out) => expect(compactCount(n)).toBe(out))
  it("never overstates the count", () => {
    for (const n of [1000, 1050, 1999, 2500, 54321, 999999]) {
      expect(parseFloat(compactCount(n)) * 1000).toBeLessThanOrEqual(n)
    }
  })
  it("does not throw on NaN or negatives", () => {
    expect(() => compactCount(NaN)).not.toThrow()
    expect(compactCount(-5)).toBe("-5")
  })
})

describe("CITY_STATE", () => {
  it("state is never empty and city names are unique and trimmed", () => {
    expect(new Set(CITIES).size).toBe(CITIES.length)
    for (const c of CITIES) {
      expect(c).toBe(c.trim())
      expect(CITY_STATE[c]).toMatch(/\S/)
    }
  })
  it.each(["Atlantis", "", "mohali", "MOHALI", "__proto__", "constructor"])("a non-listed city %j has no state (no prototype leakage)", (c) => {
    // Object.prototype keys must not be mistaken for cities
    const state = Object.prototype.hasOwnProperty.call(CITY_STATE, c) ? CITY_STATE[c] : undefined
    expect(state).toBeUndefined()
    expect(CITIES).not.toContain(c)
  })
})

describe("date helpers at the IST boundary", () => {
  it.each([
    ["2026-03-05T18:29:59Z", "2026-03-05"],
    ["2026-03-05T18:30:00Z", "2026-03-06"],
    ["2026-12-31T18:30:00Z", "2027-01-01"],
    ["2028-02-28T18:30:00Z", "2028-02-29"], // leap day
    ["2026-02-28T18:30:00Z", "2026-03-01"],
    ["2026-03-05T00:00:00+05:30", "2026-03-05"],
    ["2026-03-05T00:00:00-08:00", "2026-03-05"],
  ])("dateKey(%s) = %s", (iso, key) => expect(dateKey(iso)).toBe(key))
  it("dateKey accepts a Date and never depends on the host timezone", () => {
    expect(dateKey(new Date(Date.UTC(2026, 0, 1, 18, 30)))).toBe("2026-01-02")
  })
  it.each([
    ["2026-03-05T18:30:00Z", "12:00 AM"],
    ["2026-03-05T06:30:00Z", "12:00 PM"],
    ["2026-03-05T06:35:00Z", "12:05 PM"],
    ["2026-03-05T17:29:00Z", "10:59 PM"],
  ])("fmtTime(%s) = %s", (iso, out) => expect(fmtTime(iso)).toBe(out))
  it("formats invalid dates without throwing", () => {
    for (const f of [fmtLongDate, fmtShortDate, fmtTime, fmtDateTime, dateKey]) expect(() => f("garbage")).not.toThrow()
    expect(fmtShortDate("garbage")).toBe("Invalid Date")
  })
  it("fmtDateTime joins the short date and time", () => {
    expect(fmtDateTime("2026-03-05T06:30:00Z")).toBe("5 Mar 2026, 12:00 PM")
  })
  it.each([
    [2026, 0, 1, "2026-01-01"],
    [2026, 11, 31, "2026-12-31"],
    [2026, 8, 9, "2026-09-09"],
    [2026, 12, 1, "2026-13-01"], // out-of-range month is not normalised: callers must pass 0-11
    [5, 0, 1, "5-01-01"], // years are not padded
  ])("toIso(%p,%p,%p) = %s", (y, m, d, out) => expect(toIso(y, m, d)).toBe(out))
})

describe("buildIcs edges", () => {
  const decode = (url: string) => decodeURIComponent(url.slice(url.indexOf(",") + 1))
  const start = new Date("2026-03-05T10:00:00Z")
  it("a zero-minute session has DTEND equal to DTSTART", () => {
    const ics = decode(buildIcs("u", "T", start, 0))
    expect(ics).toContain("DTSTART:20260305T100000Z")
    expect(ics).toContain("DTEND:20260305T100000Z")
  })
  it("a session crossing midnight UTC ends on the next day", () => {
    const ics = decode(buildIcs("u", "T", new Date("2026-12-31T23:30:00Z"), 60))
    expect(ics).toContain("DTEND:20270101T003000Z")
  })
  it("uses CRLF line endings and the required envelope", () => {
    const ics = decode(buildIcs("u", "T", start, 30))
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR")
    expect(ics.split("\r\n").at(-1)).toBe("END:VCALENDAR")
    expect(ics).not.toMatch(/[^\r]\n/)
  })
  it.each([
    ["new lines", "a\r\nATTENDEE:evil", "a  ATTENDEE:evil"],
    ["commas and semicolons", "a,b;c", "a b c"],
    ["unicode", "वास्तु परामर्श", "वास्तु परामर्श"],
    ["empty", "", ""],
  ])("keeps the SUMMARY on one clean line for %s", (_n, title, summary) => {
    const lines = decode(buildIcs("u", title, start, 30)).split("\r\n")
    expect(lines).toContain(`SUMMARY:${summary}`)
    expect(lines.filter((l) => l.startsWith("ATTENDEE"))).toEqual([])
  })
  it("rejects an invalid start date loudly instead of emitting a broken calendar", () => {
    expect(() => buildIcs("u", "T", new Date("nope"), 30)).toThrow(RangeError)
  })
  it("data URL carries no raw newline or unencoded special character", () => {
    const url = buildIcs("u", "T", start, 30)
    expect(url).toMatch(/^data:text\/calendar;charset=utf-8,[^\s]+$/)
  })
  // BUG: lib/booking.ts:19 interpolates `uid` unescaped, so a CR/LF in it injects extra ICS properties. Today the uid is a
  // DB uuid so it is not exploitable, but the function is exported. Suggested fix: `uid.replace(/[^\w-]/g, "")`.
  it.failing("does not let a hostile uid inject ICS properties", () => {
    const lines = decode(buildIcs("x\r\nATTENDEE:mailto:evil@x.com", "T", start, 30)).split("\r\n")
    expect(lines.some((l) => l.startsWith("ATTENDEE"))).toBe(false)
  })
})

describe("canAddCompass edges", () => {
  const base = { status: "paid", compass_entrance_deg: null, compass_center_deg: null, compass_last_wall_deg: null }
  it.each(["paid", "data_verification", "report_preparation", "in_review"])("allowed while %s with every direction missing", (status) => {
    expect(canAddCompass({ ...base, status })).toBe(true)
  })
  it.each(["draft", "pending_payment", "delivered", "cancelled", "refunded", "PAID", "Paid", "", " paid", "paid "])("refused for status %j", (status) => {
    expect(canAddCompass({ ...base, status })).toBe(false)
  })
  it.each([
    [{ compass_entrance_deg: 10 }, true],
    [{ compass_center_deg: 10 }, true],
    [{ compass_last_wall_deg: 10 }, true],
    [{ compass_entrance_deg: 10, compass_center_deg: 20 }, true],
    [{ compass_entrance_deg: 10, compass_center_deg: 20, compass_last_wall_deg: 30 }, false],
    [{ compass_entrance_deg: 0, compass_center_deg: 0, compass_last_wall_deg: 0 }, false], // 0 degrees (north) is a real reading
    [{ compass_entrance_deg: 360, compass_center_deg: -0, compass_last_wall_deg: 0 }, false],
  ])("direction mix %j -> %s", (change, ok) => {
    expect(canAddCompass({ ...base, ...change })).toBe(ok)
  })
  it("a column the API did not return (undefined) is not treated as missing", () => {
    expect(canAddCompass({ ...base, compass_entrance_deg: 1, compass_center_deg: 1, compass_last_wall_deg: undefined as never })).toBe(false)
  })
})

describe("canAddLocation edges", () => {
  it.each(["paid", "data_verification", "report_preparation", "in_review"])("allowed in %s when no latitude is stored", (status) => {
    expect(canAddLocation({ status, properties: { latitude: null } })).toBe(true)
  })
  it.each([
    ["delivered", { latitude: null }],
    ["draft", { latitude: null }],
    ["paid", { latitude: 30.7 }],
    ["paid", { latitude: 0 }], // the equator is a stored location, not a missing one
    ["paid", { latitude: -0.0001 }],
    ["paid", null],
    ["paid", { latitude: undefined as never }],
    ["", { latitude: null }],
  ])("refused for %s / %j", (status, properties) => {
    expect(canAddLocation({ status, properties })).toBe(false)
  })
})
