/** @jest-environment node */
let forwarded: string | null = "1.1.1.1"
jest.mock("next/headers", () => ({ headers: async () => new Headers(forwarded === null ? {} : { "x-forwarded-for": forwarded }) }))
const mockLog = { error: jest.fn(), warn: jest.fn() }
jest.mock("../../lib/logger", () => ({ log: { error: (...a: unknown[]) => mockLog.error(...a), warn: (...a: unknown[]) => mockLog.warn(...a) } }))
// Every email domain accepts mail here; the DNS check has its own tests in contact-action.test.ts.
jest.mock("node:dns/promises", () => ({
  Resolver: class {
    resolveMx = async () => [{ exchange: "mx.example.net", priority: 10 }]
    resolve4 = async () => ["1.2.3.4"]
    resolve6 = async () => []
  },
}))
// No database here, so the in-memory limits are what these tests exercise (the shared limit is tested in contact-action.test.ts).
jest.mock("../../lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("no database in this test")
  },
}))
// The real render() uses a dynamic import that Jest cannot run; React's renderer produces the same markup.
jest.mock("react-email", () => ({
  ...jest.requireActual("react-email"),
  render: async (el: import("react").ReactElement) => jest.requireActual("react-dom/server").renderToStaticMarkup(el),
}))

import { sendEnquiry } from "../actions/contact"

// A realistic visitor: 9876543210 (a straight sequence) and example.com (a reserved domain) are rejected as fake.
const valid = { name: "Asha Rao", phone: "9812345670", email: "asha.rao@gmail.com", topic: "Something else", message: "Please call me about my flat.", website: "" }
const fetchMock = jest.fn()
let n = 0
const realNow = Date.now.bind(Date)
beforeEach(() => {
  forwarded = `10.1.${++n}.${Math.floor(Math.random() * 250)}`
  // Each test starts in a fresh window of the overall cap (30 messages in 10 minutes), which this file would otherwise fill.
  jest.spyOn(Date, "now").mockReturnValue(realNow() + n * 11 * 60_000)
  process.env.RESEND_API_KEY = "re_test"
  delete process.env.RESEND_API_URL
  delete process.env.CONTACT_FROM_EMAIL
  delete process.env.CONTACT_TO_EMAIL
  mockLog.error.mockClear()
  fetchMock.mockReset().mockResolvedValue(new Response("{}"))
  global.fetch = fetchMock
})
afterEach(() => jest.restoreAllMocks())

const rejects = (change: Record<string, unknown>) => sendEnquiry({ ...valid, ...change } as never)

describe("sendEnquiry validation edges", () => {
  it.each([
    ["name 1 letter", { name: "A" }],
    ["name 61 characters", { name: "a".repeat(61) }],
    ["name with digits", { name: "Asha 2" }],
    ["name with HTML", { name: "<b>Asha</b>" }],
    ["name only punctuation", { name: "..." }],
    ["name starting with a hyphen", { name: "-Asha" }],
    ["name whitespace only", { name: "     " }],
    ["name emoji only", { name: "😀😀" }],
    ["phone 9 digits", { phone: "987654321" }],
    ["phone 11 digits", { phone: "98765432101" }],
    ["phone with +91", { phone: "+919876543210" }],
    ["phone with spaces inside", { phone: "98765 43210" }],
    ["phone starting 5", { phone: "5876543210" }],
    ["phone all same digit", { phone: "7777777777" }],
    ["phone letters", { phone: "98765abcde" }],
    ["phone Arabic-Indic digits", { phone: "٩٨٧٦٥٤٣٢١٠" }],
    ["email without @", { email: "asha.example.com" }],
    ["email without TLD", { email: "asha@example" }],
    ["email double dot", { email: "as..ha@example.com" }],
    ["email leading dot", { email: ".asha@example.com" }],
    ["email with a space", { email: "as ha@example.com" }],
    ["email with header injection", { email: "a@example.com\r\nBcc: victim@x.com" }],
    ["email 101 characters", { email: `${"a".repeat(90)}@example.com` }],
    ["topic not in the list", { topic: "Free iPhone" }],
    ["topic casing", { topic: "something else" }],
    ["topic empty", { topic: "" }],
    ["message 9 characters", { message: "too short" }],
    ["message only spaces", { message: " ".repeat(50) }],
    ["message 1001 characters", { message: "m".repeat(1001) }],
  ])("rejects %s without calling Resend", async (_n, change) => {
    const r = await rejects(change)
    expect(r.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each([
    ["Devanagari name", { name: "आशा राव" }],
    ["apostrophe and hyphen name", { name: "D'Souza-Rao" }],
    ["name padded and with double spaces", { name: "  Asha    Rao  " }],
    ["name exactly 60", { name: "Venkatalakshmi Subramaniam Krishnamurthy Raghavendra Iyengar" }],
    ["message exactly 1000", { message: "Please review the kitchen and the main door of my flat. ".repeat(20).slice(0, 1000) }],
    ["message exactly 10", { message: "Call me ok" }],
    ["email with plus tag", { email: "asha+vastu@gmail.com" }],
    ["every topic", { topic: "Talk to a Vastu consultant" }],
  ])("accepts %s", async (_n, change) => {
    expect(await rejects(change)).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it.each([[null], [undefined], ["string"], [42], [[]]])("does not crash on input %j", async (input) => {
    const r = await sendEnquiry(input as never)
    expect(r.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each([
    ["numbers", { name: 123456, phone: 9876543210, email: 5, topic: 1, message: 2 }],
    ["objects", { name: {}, phone: {}, email: {}, topic: {}, message: {} }],
    ["arrays", { name: ["Asha"], phone: ["9876543210"], email: [], topic: [], message: [] }],
  ])("non-string field values (%s) are rejected", async (_n, input) => {
    expect((await sendEnquiry(input as never)).ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("a filled honeypot wins even when the rest is invalid, and does not use up the rate limit", async () => {
    expect(await sendEnquiry({ ...valid, name: "", website: "http://spam" })).toEqual({ ok: true })
    expect(await sendEnquiry(valid)).toEqual({ ok: true })
  })
  it("an invalid submission does not consume the visitor's one-a-minute allowance", async () => {
    expect((await rejects({ phone: "1" })).ok).toBe(false)
    expect(await sendEnquiry(valid)).toEqual({ ok: true })
  })
})

describe("sendEnquiry email content", () => {
  const body = () => JSON.parse(fetchMock.mock.calls[0][1].body)
  it.each([
    ["script tag", "<script>alert(1)</script> hello there"],
    ["image onerror", '<img src=x onerror="alert(1)"> hello there'],
    ["anchor", '<a href="javascript:alert(1)">x</a> hello'],
    ["style", "<style>*{display:none}</style> hello there"],
  ])("refuses %s in the message, so markup never reaches the email", async (_n, message) => {
    const r = await sendEnquiry({ ...valid, message })
    expect(r).toMatchObject({ ok: false, field: "message" })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("escapes ordinary <, & and > characters that are allowed in a message", async () => {
    await sendEnquiry({ ...valid, message: "Is a 3 < 5 & 7 > 2 room ratio fine for my flat?" })
    const { html } = body()
    expect(html).toContain("3 &lt; 5 &amp; 7 &gt; 2")
  })
  it("collapses whitespace in the name used in the subject and keeps header-breaking characters out of it", async () => {
    await sendEnquiry({ ...valid, name: "  Asha \t  Rao " })
    expect(body().subject).toBe("New enquiry from Asha Rao | Total Vastu")
    expect(body().subject).not.toMatch(/[\r\n]/)
  })
  it("sends the visitor's trimmed values", async () => {
    await sendEnquiry({ ...valid, email: "  asha.rao@gmail.com ", phone: " 9812345670 " })
    expect(body().reply_to).toBe("asha.rao@gmail.com")
  })
  it("uses the configured sender, recipient and API URL", async () => {
    process.env.CONTACT_FROM_EMAIL = "Site <site@x.com>"
    process.env.CONTACT_TO_EMAIL = "boss@x.com"
    process.env.RESEND_API_URL = "http://localhost:9999"
    await sendEnquiry(valid)
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:9999/emails")
    expect(body()).toMatchObject({ from: "Site <site@x.com>", to: "boss@x.com" })
  })
  it("sends a plain-text alternative that carries the same message", async () => {
    await sendEnquiry(valid)
    expect(body().text).toContain("Please call me about my flat.")
  })
  it("calls Resend with a bearer key and an abort signal (no hanging requests)", async () => {
    await sendEnquiry(valid)
    const init = fetchMock.mock.calls[0][1]
    expect(init.headers.Authorization).toBe("Bearer re_test")
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
  it("never logs the API key or the visitor's details on failure", async () => {
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }))
    await sendEnquiry(valid)
    const logged = JSON.stringify(mockLog.error.mock.calls)
    for (const secret of ["re_test", "9812345670", "asha.rao@gmail.com"]) expect(logged).not.toContain(secret)
  })
})

describe("sendEnquiry rate limit", () => {
  it("is per IP: another visitor is not blocked", async () => {
    forwarded = "9.9.9.1"
    expect((await sendEnquiry(valid)).ok).toBe(true)
    forwarded = "9.9.9.2"
    expect((await sendEnquiry(valid)).ok).toBe(true)
    forwarded = "9.9.9.1"
    expect((await sendEnquiry(valid)).ok).toBe(false)
  })
  it("uses the address the proxy added (the last one), so a visitor faking the first one does not get around it", async () => {
    forwarded = "7.7.7.7, 1.2.3.4"
    expect((await sendEnquiry(valid)).ok).toBe(true)
    forwarded = "8.8.8.8, 1.2.3.4" // the visitor changed the part they control
    expect((await sendEnquiry(valid)).ok).toBe(false)
    forwarded = "7.7.7.7, 5.6.7.8" // a different real visitor behind the same fake value
    expect((await sendEnquiry(valid)).ok).toBe(true)
  })
  it("visitors without the header share one bucket", async () => {
    forwarded = null
    const first = await sendEnquiry(valid)
    const second = await sendEnquiry(valid)
    expect([first.ok, second.ok]).toEqual([true, false])
  })
  it("tells the visitor to wait, and does not call Resend a second time", async () => {
    forwarded = "8.8.8.8"
    await sendEnquiry(valid)
    const r = await sendEnquiry(valid)
    expect(r).toEqual({ ok: false, error: "Please wait a minute before sending another message." })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it("the allowance returns after a minute", async () => {
    forwarded = "6.6.6.6"
    const start = Date.now()
    const spy = jest.spyOn(Date, "now").mockReturnValue(start)
    await sendEnquiry(valid)
    spy.mockReturnValue(start + 59_000)
    expect((await sendEnquiry(valid)).ok).toBe(false)
    spy.mockReturnValue(start + 60_000)
    expect((await sendEnquiry(valid)).ok).toBe(true)
  })
  it("two simultaneous submissions from one visitor send only one email", async () => {
    forwarded = "5.5.5.5"
    const results = await Promise.all([sendEnquiry(valid), sendEnquiry(valid), sendEnquiry(valid)])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("sendEnquiry upstream failures", () => {
  it.each([
    ["Missing key", () => delete process.env.RESEND_API_KEY],
    ["Empty key", () => (process.env.RESEND_API_KEY = "")],
  ])("%s: generic failure, nothing sent", async (_n, arrange) => {
    arrange()
    const r = await sendEnquiry(valid)
    expect(r.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each([[400], [401], [422], [429], [500], [503]])("Resend %d is a generic failure that does not echo Resend's text", async (status) => {
    fetchMock.mockResolvedValueOnce(new Response("API key re_test is invalid", { status }))
    const r = await sendEnquiry(valid)
    expect(r).toEqual({ ok: false, error: "Sorry, we could not send your message. Please try again or call us." })
  })
  it("a timeout lets the visitor retry immediately", async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("timeout"), { name: "TimeoutError" }))
    expect((await sendEnquiry(valid)).ok).toBe(false)
    expect((await sendEnquiry(valid)).ok).toBe(true)
  })
})
