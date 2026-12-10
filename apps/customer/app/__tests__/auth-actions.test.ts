/** @jest-environment node */
import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockDev = jest.fn()
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../../lib/auth/dev-auth", () => ({ devSignIn: (...a: unknown[]) => mockDev(...a) }))
jest.mock("next/navigation", () => ({
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))

const env = { ...process.env }
beforeEach(() => {
  jest.resetModules()
  jest.clearAllMocks()
  for (const l of ["error", "warn", "info"] as const) jest.spyOn(console, l).mockImplementation(() => undefined)
})
afterEach(() => {
  process.env = { ...env }
})
const load = (appEnv: string, otp?: string) => {
  process.env.APP_ENV = appEnv
  if (otp) process.env.DEV_OTP = otp
  else delete process.env.DEV_OTP
  return import("../actions/auth")
}

describe("requestOtp", () => {
  it("rejects a number that is not an Indian mobile", async () => {
    expect(await (await load("development", "123456")).requestOtp("123")).toEqual({ ok: false, error: "invalid_phone" })
  })
  it("with stubbed services it sends nothing and is ok only if the dev login is on", async () => {
    expect(await (await load("development", "123456")).requestOtp("9876543210")).toEqual({ ok: true })
    jest.resetModules()
    expect(await (await load("staging")).requestOtp("9876543210")).toEqual({ ok: false, error: "send_failed" })
  })
  it("in production it asks Supabase for a real SMS, mapping 429 to rate_limited", async () => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    expect(await (await load("production")).requestOtp("9876543210")).toEqual({ ok: true })
    expect(sb.auth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210" })
    sb.auth.signInWithOtp.mockResolvedValue({ error: { status: 429, message: "slow down" } } as never)
    expect(await (await load("production")).requestOtp("9876543210")).toEqual({ ok: false, error: "rate_limited" })
    sb.auth.signInWithOtp.mockResolvedValue({ error: { status: 500, message: "x" } } as never)
    expect(await (await load("production")).requestOtp("9876543210")).toEqual({ ok: false, error: "send_failed" })
  })
})

describe("verifyOtp", () => {
  it("rejects malformed numbers and codes without any lookup", async () => {
    const m = await load("development", "123456")
    expect(await m.verifyOtp("123", "123456")).toEqual({ ok: false, error: "bad_code" })
    expect(await m.verifyOtp("9876543210", "12345")).toEqual({ ok: false, error: "bad_code" })
    expect(await m.verifyOtp("9876543210", "abcdef")).toEqual({ ok: false, error: "bad_code" })
    expect(mockDev).not.toHaveBeenCalled()
  })
  it("stubbed: delegates to the dev sign-in", async () => {
    const m = await load("development", "123456")
    mockDev.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false })
    expect(await m.verifyOtp("9876543210", "123456")).toEqual({ ok: true })
    expect(await m.verifyOtp("9876543210", "123456")).toEqual({ ok: false, error: "bad_code" })
  })
  it("production: verifies the SMS code with Supabase", async () => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    const m = await load("production")
    expect(await m.verifyOtp("9876543210", "123456")).toEqual({ ok: true })
    expect(sb.auth.verifyOtp).toHaveBeenCalledWith({ phone: "+919876543210", token: "123456", type: "sms" })
    sb.auth.verifyOtp.mockResolvedValue({ error: { message: "expired" } } as never)
    expect(await m.verifyOtp("9876543210", "123456")).toEqual({ ok: false, error: "bad_code" })
  })
})

it("signOut ends the session and goes home", async () => {
  const sb = fakeSupabase()
  mockServer.mockResolvedValue(sb)
  await expect((await load("development", "1")).signOut()).rejects.toThrow("NEXT_REDIRECT:/")
  expect(sb.auth.signOut).toHaveBeenCalledWith({ scope: "local" })
})
