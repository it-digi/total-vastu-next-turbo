/** @jest-environment node */
jest.mock("server-only", () => ({}), { virtual: true })
import { createHmac } from "node:crypto"

function load(appEnv: string) {
  jest.resetModules()
  process.env.APP_ENV = appEnv
  return (require("../route") as typeof import("../route")).POST
}
const POST = load("production")

const key = Buffer.from("test-hook-secret-test-hook-secret")
const body = JSON.stringify({ user: { phone: "919876543210" }, sms: { otp: "561166" } })

function request(payload = body, { signWith = key, ageSeconds = 0 } = {}) {
  const ts = String(Math.floor(Date.now() / 1000) - ageSeconds)
  const sig = createHmac("sha256", signWith).update(`msg_1.${ts}.${payload}`).digest("base64")
  return new Request("http://localhost/api/auth/send-sms", {
    method: "POST",
    body: payload,
    headers: { "webhook-id": "msg_1", "webhook-timestamp": ts, "webhook-signature": `v1,${sig}` },
  })
}

describe("send-sms hook", () => {
  const send = jest.fn()
  beforeEach(() => {
    process.env.SEND_SMS_HOOK_SECRET = `v1,whsec_${key.toString("base64")}`
    process.env.TWOFACTOR_API_KEY = "KEY"
    delete process.env.TWOFACTOR_TEMPLATE
    send.mockReset().mockResolvedValue(Response.json({ Status: "Success", Details: "id" }))
    global.fetch = send
    jest.spyOn(console, "error").mockImplementation(() => {})
    jest.spyOn(console, "warn").mockImplementation(() => {})
  })
  afterEach(() => jest.restoreAllMocks())

  it("sends the code through 2Factor", async () => {
    expect((await POST(request())).status).toBe(200)
    expect(send.mock.calls[0][0]).toBe("https://2factor.in/API/V1/KEY/SMS/+919876543210/561166")
  })

  it("appends the template name when set", async () => {
    process.env.TWOFACTOR_TEMPLATE = "Login OTP"
    await POST(request())
    expect(send.mock.calls[0][0]).toMatch(/561166\/Login%20OTP$/)
  })

  it("refuses a forged or stale request without sending", async () => {
    expect((await POST(request(body, { signWith: Buffer.from("wrong") }))).status).toBe(401)
    expect((await POST(request(body, { ageSeconds: 600 }))).status).toBe(401)
    expect(send).not.toHaveBeenCalled()
  })

  it("refuses a non-Indian number", async () => {
    const abroad = JSON.stringify({ user: { phone: "+15551234567" }, sms: { otp: "561166" } })
    expect((await POST(request(abroad))).status).toBe(400)
    expect(send).not.toHaveBeenCalled()
  })

  it.each(["development", "staging"])("sends nothing in %s", async (appEnv) => {
    expect((await load(appEnv)(request())).status).toBe(403)
    expect(send).not.toHaveBeenCalled()
  })

  it("reports a 2Factor rejection", async () => {
    send.mockResolvedValue(Response.json({ Status: "Error", Details: "Invalid API Key" }))
    expect((await POST(request())).status).toBe(502)
  })
})
