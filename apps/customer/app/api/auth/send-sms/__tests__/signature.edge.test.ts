/** @jest-environment node */
import { createHmac } from "node:crypto"

const mockLog = { error: jest.fn(), warn: jest.fn() }
const mockEnv = { APP_ENV: "production", stubServices: false }
jest.mock("../../../../../lib/app-env", () => ({
  get APP_ENV() { return mockEnv.APP_ENV },
  get stubServices() { return mockEnv.stubServices },
}))
jest.mock("../../../../../lib/logger", () => ({ log: { error: (...a: unknown[]) => mockLog.error(...a), warn: (...a: unknown[]) => mockLog.warn(...a) } }))

import { POST } from "../route"

const KEY = Buffer.from("a-32-byte-long-test-signing-key!")
const SECRET = `v1,whsec_${KEY.toString("base64")}`
const now = () => Math.floor(Date.now() / 1000)
const sig = (body: string, ts: number, id = "msg_1", key: Buffer = KEY) => `v1,${createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64")}`
const good = JSON.stringify({ user: { phone: "+919876543210" }, sms: { otp: "123456" } })

function req(body: string, headers: Record<string, string | undefined> = {}, ts = now()) {
  const h: Record<string, string> = { "webhook-id": "msg_1", "webhook-timestamp": String(ts), "webhook-signature": sig(body, ts) }
  for (const [k, v] of Object.entries(headers)) {
    if (v === undefined) delete h[k]
    else h[k] = v
  }
  return new Request("http://x/api/auth/send-sms", { method: "POST", body, headers: h })
}
const ok2factor = () => jest.fn(async () => new Response(JSON.stringify({ Status: "Success", Details: "sid" }), { status: 200 }))

beforeEach(() => {
  jest.clearAllMocks()
  mockEnv.APP_ENV = "production"
  mockEnv.stubServices = false
  process.env.SEND_SMS_HOOK_SECRET = SECRET
  process.env.TWOFACTOR_API_KEY = "KEY-SECRET-123"
  delete process.env.TWOFACTOR_TEMPLATE
  global.fetch = ok2factor() as never
})

describe("send-sms environment gating", () => {
  it.each(["development", "staging"])("403 in %s even with a perfectly signed request (no real SMS outside production)", async (env) => {
    mockEnv.APP_ENV = env
    mockEnv.stubServices = true
    expect((await POST(req(good))).status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })
  it.each([["SEND_SMS_HOOK_SECRET"], ["TWOFACTOR_API_KEY"]])("500 when %s is missing or empty", async (name) => {
    for (const value of [undefined, ""]) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
      expect((await POST(req(good))).status).toBe(500)
    }
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe("send-sms signature verification", () => {
  const ts = now()
  it.each([
    ["missing webhook-id", { "webhook-id": undefined }],
    ["missing webhook-timestamp", { "webhook-timestamp": undefined }],
    ["missing webhook-signature", { "webhook-signature": undefined }],
    ["empty signature", { "webhook-signature": "" }],
    ["signature only the v1 prefix", { "webhook-signature": "v1," }],
    ["signature of garbage", { "webhook-signature": "v1,AAAA" }],
    ["signature from a different id", { "webhook-id": "msg_2" }],
    ["timestamp altered by 1 second", { "webhook-timestamp": String(ts + 1) }],
    ["non-numeric timestamp", { "webhook-timestamp": "abc" }],
    ["timestamp 'NaN'", { "webhook-timestamp": "NaN" }],
    ["timestamp 'Infinity'", { "webhook-timestamp": "Infinity" }],
    ["timestamp in exponent form", { "webhook-timestamp": "1e3" }],
    ["timestamp zero", { "webhook-timestamp": "0" }],
    ["timestamp is whitespace", { "webhook-timestamp": " " }],
  ])("401 for %s", async (_n, headers) => {
    expect((await POST(req(good, headers, ts))).status).toBe(401)
    expect(fetch).not.toHaveBeenCalled()
  })
  it("401 when the body is tampered after signing (the phone swapped for a premium number)", async () => {
    const signed = req(good)
    const sigHeader = signed.headers.get("webhook-signature")!
    const tampered = good.replace("9876543210", "9000000000")
    expect((await POST(req(tampered, { "webhook-signature": sigHeader }))).status).toBe(401)
    expect(fetch).not.toHaveBeenCalled()
  })
  it("401 when signed with another secret", async () => {
    const other = Buffer.from("another-secret-another-secret-12")
    expect((await POST(req(good, { "webhook-signature": sig(good, ts, "msg_1", other) }, ts))).status).toBe(401)
  })
  it("401 when the body has one extra trailing character", async () => {
    const r = req(good)
    const h = r.headers.get("webhook-signature")!
    expect((await POST(req(good + " ", { "webhook-signature": h }))).status).toBe(401)
  })
  it.each([
    ["299 seconds old", -299, 200],
    ["298 seconds old", -298, 200],
    ["302 seconds old", -302, 401],
    ["one hour old (replay)", -3600, 401],
    ["299 seconds in the future", 299, 200],
    ["10 minutes in the future", 600, 401],
    ["a day old", -86_400, 401],
  ])("a request %s -> %d", async (_n, offset, status) => {
    const t = now() + offset
    expect((await POST(req(good, {}, t))).status).toBe(status)
  })
  it("accepts when one of several space-separated signatures is valid (key rotation)", async () => {
    const t = now()
    const header = `v1,${"A".repeat(44)} ${sig(good, t)} v1,${"B".repeat(44)}`
    expect((await POST(req(good, { "webhook-signature": header }, t))).status).toBe(200)
  })
  it("accepts a secret stored without the v1,whsec_ prefix only if it is the raw base64 key", async () => {
    process.env.SEND_SMS_HOOK_SECRET = KEY.toString("base64")
    expect((await POST(req(good))).status).toBe(200)
  })
  it("a signature of the wrong length is rejected without throwing (timingSafeEqual would)", async () => {
    const t = now()
    const longer = sig(good, t) + "AAAA"
    expect((await POST(req(good, { "webhook-signature": longer }, t))).status).toBe(401)
  })
  it("never logs the secret, API key, OTP or phone number when rejecting", async () => {
    await POST(req(good, { "webhook-signature": "v1,nope" }))
    const logged = JSON.stringify([mockLog.error.mock.calls, mockLog.warn.mock.calls])
    for (const secret of [SECRET, "KEY-SECRET-123", "123456", "9876543210"]) expect(logged).not.toContain(secret)
  })
})

describe("send-sms payload edges", () => {
  const send = (payload: unknown) => POST(req(typeof payload === "string" ? payload : JSON.stringify(payload)))
  it.each([
    ["not JSON", "nope"],
    ["empty body", ""],
    ["JSON null", "null"],
    ["JSON number", "42"],
    ["JSON array", "[]"],
    ["empty object", {}],
    ["no user", { sms: { otp: "123456" } }],
    ["no sms", { user: { phone: "+919876543210" } }],
    ["phone is null", { user: { phone: null }, sms: { otp: "123456" } }],
    ["phone is a number", { user: { phone: 919876543210 }, sms: { otp: "123456" } }, 200],
    ["phone is empty", { user: { phone: "" }, sms: { otp: "123456" } }],
    ["foreign phone", { user: { phone: "+447911123456" }, sms: { otp: "123456" } }],
    ["landline-like number", { user: { phone: "+912212345678" }, sms: { otp: "123456" } }],
    ["otp 5 digits", { user: { phone: "+919876543210" }, sms: { otp: "12345" } }],
    ["otp 7 digits", { user: { phone: "+919876543210" }, sms: { otp: "1234567" } }],
    ["otp with letters", { user: { phone: "+919876543210" }, sms: { otp: "12345a" } }],
    ["otp with a leading space", { user: { phone: "+919876543210" }, sms: { otp: " 123456" } }],
    ["otp with a trailing newline", { user: { phone: "+919876543210" }, sms: { otp: "123456\n" } }],
    ["otp as a number", { user: { phone: "+919876543210" }, sms: { otp: 123456 } }],
    ["otp null", { user: { phone: "+919876543210" }, sms: { otp: null } }],
    ["otp path-injection", { user: { phone: "+919876543210" }, sms: { otp: "1/../../" } }],
  ] as [string, unknown, number?][])("%s", async (_n, payload, status = 400) => {
    const res = await send(payload)
    expect(res.status).toBe(status)
    if (status === 400) expect(fetch).not.toHaveBeenCalled()
  })
  it("normalises the phone to E.164 before calling 2Factor", async () => {
    await send({ user: { phone: "919876543210" }, sms: { otp: "654321" } })
    expect((fetch as jest.Mock).mock.calls[0][0]).toBe("https://2factor.in/API/V1/KEY-SECRET-123/SMS/+919876543210/654321")
  })
  it("adds the URL-encoded template name when configured", async () => {
    process.env.TWOFACTOR_TEMPLATE = "Login OTP/v2?"
    await send(JSON.parse(good))
    expect((fetch as jest.Mock).mock.calls[0][0]).toBe("https://2factor.in/API/V1/KEY-SECRET-123/SMS/+919876543210/123456/Login%20OTP%2Fv2%3F")
  })
  it("calls 2Factor with POST, no caching and a short timeout", async () => {
    await send(JSON.parse(good))
    const init = (fetch as jest.Mock).mock.calls[0][1]
    expect(init).toMatchObject({ method: "POST", cache: "no-store" })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
  it("a successful send answers 200 with an empty JSON object", async () => {
    const res = await send(JSON.parse(good))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({})
  })
})

describe("send-sms upstream failures", () => {
  const body = () => POST(req(good))
  it.each([
    ["Status Error", () => new Response(JSON.stringify({ Status: "Error", Details: "Invalid API" }), { status: 200 })],
    ["Status missing", () => new Response("{}", { status: 200 })],
    ["Status lower-case success", () => new Response(JSON.stringify({ Status: "success" }), { status: 200 })],
    ["HTTP 500 even with Success", () => new Response(JSON.stringify({ Status: "Success" }), { status: 500 })],
    ["HTTP 429", () => new Response(JSON.stringify({ Status: "Error" }), { status: 429 })],
  ])("502 for 2Factor %s", async (_n, make) => {
    global.fetch = jest.fn(async () => make()) as never
    const res = await body()
    expect(res.status).toBe(502)
    expect((await res.json()).error.message).toBe("Could not send the code")
  })
  it("502 when 2Factor answers with HTML (res.json throws)", async () => {
    global.fetch = jest.fn(async () => new Response("<html>gateway</html>", { status: 200 })) as never
    expect((await body()).status).toBe(502)
  })
  it("502 on timeout, and the log carries only the error name (the URL holds the API key, phone and OTP)", async () => {
    global.fetch = jest.fn(async () => {
      throw Object.assign(new Error("request to https://2factor.in/API/V1/KEY-SECRET-123/SMS/+919876543210/123456 timed out"), { name: "TimeoutError" })
    }) as never
    const res = await body()
    expect(res.status).toBe(502)
    const logged = JSON.stringify(mockLog.error.mock.calls)
    expect(logged).toContain("TimeoutError")
    for (const secret of ["KEY-SECRET-123", "123456", "9876543210"]) expect(logged).not.toContain(secret)
    expect(JSON.stringify(await res.json())).not.toContain("KEY-SECRET-123")
  })
  it("the error response uses Supabase's hook error shape", async () => {
    global.fetch = jest.fn(async () => new Response("{}", { status: 200 })) as never
    expect(await (await body()).json()).toEqual({ error: { http_code: 502, message: "Could not send the code" } })
  })
})
