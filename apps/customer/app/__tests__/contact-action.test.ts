/** @jest-environment node */
let ip = "1.1.1.1"
jest.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": ip }) }))
jest.mock("../../lib/logger", () => ({ log: { error: jest.fn(), warn: jest.fn() } }))
// The shared (database) rate limit: by default every slot is free.
const rpc = jest.fn()
jest.mock("../../lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }))
// DNS answers per domain: an array of MX exchanges, or an error code.
const dnsAnswers: Record<string, string[] | string> = {}
const lookup = (domain: string, kind: "mx" | "a") => {
  const answer = dnsAnswers[domain] ?? ["mx.google.com"]
  if (typeof answer === "string") return Promise.reject(Object.assign(new Error(answer), { code: answer }))
  return Promise.resolve(kind === "mx" ? answer.map((exchange) => ({ exchange, priority: 10 })) : [])
}
jest.mock("node:dns/promises", () => ({
  Resolver: class {
    resolveMx = (d: string) => lookup(d, "mx")
    resolve4 = (d: string) => (dnsAnswers[`a:${d}`] ? Promise.resolve(["1.2.3.4"]) : lookup(d, "a"))
    resolve6 = (d: string) => lookup(d, "a")
  },
}))
// The real render() uses a dynamic import that Jest cannot run; React's renderer produces the same markup.
jest.mock("react-email", () => ({
  ...jest.requireActual("react-email"),
  render: async (el: import("react").ReactElement) => jest.requireActual("react-dom/server").renderToStaticMarkup(el),
}))

import { sendEnquiry } from "../actions/contact"

const valid = { name: "Asha Rao", phone: "9812345670", email: "asha.rao@gmail.com", topic: "Something else", message: "Please call me about my flat.", website: "" }
const fetchMock = jest.fn()

beforeEach(() => {
  ip = `10.0.0.${Math.random()}`
  process.env.RESEND_API_KEY = "re_test"
  fetchMock.mockReset().mockResolvedValue(new Response("{}"))
  rpc.mockReset().mockImplementation(async (name: string) => (name === "enquiry_slot" ? { data: [{ status: "ok", attempt_id: 7 }], error: null } : { data: null, error: null }))
  global.fetch = fetchMock
})

it("emails the enquiry with the visitor as reply-to", async () => {
  expect(await sendEnquiry(valid)).toEqual({ ok: true })
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe("https://api.resend.com/emails")
  expect(init.headers.Authorization).toBe("Bearer re_test")
  expect(JSON.parse(init.body)).toMatchObject({ to: "contact@totalvastu.com", reply_to: "asha.rao@gmail.com" })
  const { html, text } = JSON.parse(init.body)
  for (const part of ["Asha Rao", "+91 9812345670", "Something else", "Please call me about my flat."]) {
    expect(html).toContain(part)
    expect(text).toContain(part)
  }
})

it.each([
  ["bad phone", { phone: "123" }],
  ["unknown topic", { topic: "Buy my pills" }],
  ["oversized message", { message: "x".repeat(1001) }],
])("rejects %s without sending", async (_, change) => {
  expect((await sendEnquiry({ ...valid, ...change })).ok).toBe(false)
  expect(fetchMock).not.toHaveBeenCalled()
})

it.each([
  ["a fake name", { name: "asdf" }, "name"],
  ["a made-up phone number", { phone: "9999999999" }, "phone"],
  ["a throwaway email", { email: "asha@mailinator.com" }, "email"],
  ["a message with a link", { message: "Buy now at https://spam.example today" }, "message"],
])("rejects %s and names the field", async (_, change, field) => {
  const result = await sendEnquiry({ ...valid, ...change })
  expect(result).toMatchObject({ ok: false, field })
  expect(fetchMock).not.toHaveBeenCalled()
})

it("rejects an email domain that cannot receive mail", async () => {
  dnsAnswers["no-mail.in"] = "ENOTFOUND"
  dnsAnswers["null-mx.in"] = ["."]
  for (const email of ["asha@no-mail.in", "asha@null-mx.in"])
    expect(await sendEnquiry({ ...valid, email })).toEqual({ ok: false, field: "email", error: expect.stringMatching(/cannot receive mail/) })
  expect(fetchMock).not.toHaveBeenCalled()
})

it("accepts a domain with only an A record, and lets a DNS outage through", async () => {
  dnsAnswers["a-only.in"] = "ENODATA"
  dnsAnswers["a:a-only.in"] = ["1.2.3.4"]
  dnsAnswers["dns-down.in"] = "ETIMEOUT"
  expect(await sendEnquiry({ ...valid, email: "asha@a-only.in" })).toEqual({ ok: true })
  ip = "10.9.9.9"
  expect(await sendEnquiry({ ...valid, email: "asha@dns-down.in" })).toEqual({ ok: true })
})

it("drops bot submissions silently", async () => {
  expect(await sendEnquiry({ ...valid, website: "spam" })).toEqual({ ok: true })
  expect(fetchMock).not.toHaveBeenCalled()
})

it("fails when the key is missing", async () => {
  delete process.env.RESEND_API_KEY
  expect((await sendEnquiry(valid)).ok).toBe(false)
  expect(fetchMock).not.toHaveBeenCalled()
})

it("allows one message a minute per visitor", async () => {
  await sendEnquiry(valid)
  expect((await sendEnquiry(valid)).ok).toBe(false)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it.each([
  ["Resend rejects", () => fetchMock.mockResolvedValueOnce(new Response("domain not verified", { status: 403 }))],
  ["the network fails", () => fetchMock.mockRejectedValueOnce(new Error("offline"))],
])("reports failure when %s, and lets the visitor retry", async (_, arrange) => {
  arrange()
  expect((await sendEnquiry(valid)).ok).toBe(false)
  expect((await sendEnquiry(valid)).ok).toBe(true)
})

it("refuses markup in the message and escapes the characters it allows", async () => {
  expect(await sendEnquiry({ ...valid, message: '<a href="https://evil.test">click me</a>' })).toMatchObject({ ok: false, field: "message" })
  expect(fetchMock).not.toHaveBeenCalled()
  await sendEnquiry({ ...valid, message: "Is a plot < 200 sq yd & facing south > OK for us?" })
  const { html } = JSON.parse(fetchMock.mock.calls[0][1].body)
  expect(html).toContain("&lt; 200 sq yd &amp; facing south &gt;")
})

it("rate limits on the address the proxy added, so a faked x-forwarded-for does not get around it", async () => {
  ip = "6.6.6.6, 10.20.30.40"
  expect(await sendEnquiry(valid)).toEqual({ ok: true })
  ip = "7.7.7.7, 10.20.30.40" // the visitor changed the part they control
  expect(await sendEnquiry(valid)).toMatchObject({ ok: false, error: expect.stringMatching(/wait a minute/) })
})

it("limits attempts per visitor before any DNS lookup", async () => {
  ip = "10.50.50.50"
  const results = []
  for (let i = 0; i < 12; i++) results.push(await sendEnquiry({ ...valid, email: `asha${i}@nowhere-${i}.in` }))
  expect(results.at(-1)).toMatchObject({ ok: false, error: expect.stringMatching(/wait a minute before trying again/) })
})

it("uses the shared database limit, so it holds across server instances and restarts", async () => {
  rpc.mockResolvedValueOnce({ data: [{ status: "visitor", attempt_id: null }], error: null })
  expect(await sendEnquiry(valid)).toMatchObject({ ok: false, error: expect.stringMatching(/wait a minute/) })
  ip = "10.70.0.1"
  rpc.mockResolvedValueOnce({ data: [{ status: "busy", attempt_id: null }], error: null })
  expect(await sendEnquiry(valid)).toMatchObject({ ok: false, error: expect.stringMatching(/a lot of messages/) })
  expect(fetchMock).not.toHaveBeenCalled()
  const [, args] = rpc.mock.calls[0]
  expect(args.p_visitor).toMatch(/^[0-9a-f]{64}$/) // a hash, never the raw IP
  expect(JSON.stringify(rpc.mock.calls)).not.toContain("10.70.0.1")
})

it("gives the database slot back when the email fails, and still works if the database is down", async () => {
  fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }))
  expect((await sendEnquiry(valid)).ok).toBe(false)
  expect(rpc).toHaveBeenCalledWith("enquiry_release", { p_attempt_id: 7 })
  ip = "10.70.0.2"
  rpc.mockRejectedValueOnce(new Error("db down"))
  expect(await sendEnquiry(valid)).toEqual({ ok: true })
})

// Keep last: it fills the shared limit for this module.
it("caps the total number of messages, whatever the number of visitors", async () => {
  let busy: Awaited<ReturnType<typeof sendEnquiry>> | undefined
  for (let i = 0; i < 40 && !busy; i++) {
    ip = `10.60.0.${i}`
    const result = await sendEnquiry(valid)
    if (!result.ok) busy = result
  }
  expect(busy).toMatchObject({ ok: false, error: expect.stringMatching(/a lot of messages/) })
  expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(30)
})
