/** @jest-environment node */
import { createHmac } from "node:crypto"

jest.mock("../../../../../lib/app-env", () => ({ APP_ENV: "production", stubServices: false }))
jest.mock("../../../../../lib/logger", () => ({ log: { error: jest.fn(), warn: jest.fn() } }))

import { POST } from "../route"

const KEY = Buffer.from("secret")
const signed = (body: string, timestamp = Math.floor(Date.now() / 1000)) =>
  new Request("http://x/api/auth/send-sms", {
    method: "POST",
    body,
    headers: {
      "webhook-id": "1",
      "webhook-timestamp": String(timestamp),
      "webhook-signature": `v1,${createHmac("sha256", KEY).update(`1.${timestamp}.${body}`).digest("base64")}`,
    },
  })

beforeEach(() => {
  process.env.SEND_SMS_HOOK_SECRET = `v1,whsec_${KEY.toString("base64")}`
  process.env.TWOFACTOR_API_KEY = "key"
  global.fetch = jest.fn()
})

it("is refused while SMS is not configured", async () => {
  delete process.env.TWOFACTOR_API_KEY
  expect((await POST(signed("{}"))).status).toBe(500)
})

it.each([
  ["an unsigned request", new Request("http://x", { method: "POST", body: "{}" }), 401],
  ["a replayed request", signed("{}", Math.floor(Date.now() / 1000) - 3600), 401],
  ["a body that is not JSON", signed("nope"), 400],
  ["a foreign phone number", signed(JSON.stringify({ user: { phone: "+15551234567" }, sms: { otp: "123456" } })), 400],
])("rejects %s without sending", async (_, request, status) => {
  expect((await POST(request)).status).toBe(status)
  expect(fetch).not.toHaveBeenCalled()
})
