/** @jest-environment node */
let ip = "1.1.1.1"
jest.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": ip }) }))
jest.mock("../../lib/logger", () => ({ log: { error: jest.fn() } }))
// The real render() uses a dynamic import that Jest cannot run; React's renderer produces the same markup.
jest.mock("react-email", () => ({
  ...jest.requireActual("react-email"),
  render: async (el: import("react").ReactElement) => jest.requireActual("react-dom/server").renderToStaticMarkup(el),
}))

import { sendEnquiry } from "../actions/contact"

const valid = { name: "Asha Rao", phone: "9876543210", email: "asha@example.com", topic: "Something else", message: "Please call me about my flat.", website: "" }
const fetchMock = jest.fn()

beforeEach(() => {
  ip = `10.0.0.${Math.random()}`
  process.env.RESEND_API_KEY = "re_test"
  fetchMock.mockReset().mockResolvedValue(new Response("{}"))
  global.fetch = fetchMock
})

it("emails the enquiry with the visitor as reply-to", async () => {
  expect(await sendEnquiry(valid)).toEqual({ ok: true })
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe("https://api.resend.com/emails")
  expect(init.headers.Authorization).toBe("Bearer re_test")
  expect(JSON.parse(init.body)).toMatchObject({ to: "contact@totalvastu.com", reply_to: "asha@example.com" })
  const { html, text } = JSON.parse(init.body)
  for (const part of ["Asha Rao", "+91 9876543210", "Something else", "Please call me about my flat."]) {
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

it("escapes markup typed into the message", async () => {
  await sendEnquiry({ ...valid, message: '<a href="https://evil.test">click me</a>' })
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).html).not.toContain('<a href="https://evil.test"')
})
