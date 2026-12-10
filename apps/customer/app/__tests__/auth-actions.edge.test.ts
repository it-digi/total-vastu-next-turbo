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
  if (otp === undefined) delete process.env.DEV_OTP
  else process.env.DEV_OTP = otp
  return import("../actions/auth")
}

describe("requestOtp edges", () => {
  it.each([
    [""], ["   "], ["12345"], ["abcdefghij"], ["0000000000"], ["+1 555 123 4567"],
  ])("invalid number %j is refused before anything is sent", async (phone) => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    expect(await (await load("production")).requestOtp(phone)).toEqual({ ok: false, error: "invalid_phone" })
    expect(sb.auth.signInWithOtp).not.toHaveBeenCalled()
  })
  it.each([
    ["9876543210"], ["+91 98765 43210"], ["09876543210"], ["919876543210"],
  ])("normalises %j to the same E.164 number for Supabase", async (phone) => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    expect(await (await load("production")).requestOtp(phone)).toEqual({ ok: true })
    expect(sb.auth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210" })
  })
  it.each([
    [429, "rate_limited"],
    [400, "send_failed"],
    [500, "send_failed"],
    [undefined, "send_failed"],
  ])("Supabase status %p -> %s", async (status, error) => {
    const sb = fakeSupabase()
    sb.auth.signInWithOtp.mockResolvedValue({ error: { status, message: "x" } } as never)
    mockServer.mockResolvedValue(sb)
    expect(await (await load("production")).requestOtp("9876543210")).toEqual({ ok: false, error })
  })
  it.each([
    ["development, default code", "development", undefined, true],
    ["development, custom code", "development", "654321", true],
    ["staging without a code (dev login is off)", "staging", undefined, false],
    ["staging with a code", "staging", "424242", true],
    ["staging with an empty code", "staging", "", false],
  ])("stubbed %s -> ok=%s and Supabase is never asked to send SMS", async (_n, appEnv, otp, ok) => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    const r = await (await load(appEnv, otp)).requestOtp("9876543210")
    expect(r.ok).toBe(ok)
    expect(sb.auth.signInWithOtp).not.toHaveBeenCalled()
  })
  it("production ignores DEV_OTP completely (never an SMS-free login)", async () => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    await (await load("production", "123456")).requestOtp("9876543210")
    expect(sb.auth.signInWithOtp).toHaveBeenCalled()
  })
  it("never logs the phone number or code when the real SMS path fails", async () => {
    const sb = fakeSupabase()
    sb.auth.signInWithOtp.mockResolvedValue({ error: { status: 500, message: "boom" } } as never)
    mockServer.mockResolvedValue(sb)
    await (await load("production")).requestOtp("9876543210")
    const logged = JSON.stringify((console.error as jest.Mock).mock.calls)
    expect(logged).not.toContain("9876543210")
  })
})

describe("verifyOtp edges", () => {
  it.each([
    [""], ["1"], ["12345"], ["1234567"], ["12345a"], [" 123456"], ["123456 "], ["123456\n"], ["١٢٣٤٥٦"], ["12 3456"], ["1e5000"], ["123456'; --"],
  ])("code %j is refused without contacting Supabase or the dev login", async (code) => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    const m = await load("production")
    expect(await m.verifyOtp("9876543210", code)).toEqual({ ok: false, error: "bad_code" })
    expect(sb.auth.verifyOtp).not.toHaveBeenCalled()
    expect(mockDev).not.toHaveBeenCalled()
  })
  it.each([[""], ["123"], ["+1 555 123 4567"], ["abcdefghij"]])("phone %j with a well-formed code is a bad_code", async (phone) => {
    const m = await load("development", "123456")
    expect(await m.verifyOtp(phone, "123456")).toEqual({ ok: false, error: "bad_code" })
    expect(mockDev).not.toHaveBeenCalled()
  })
  it("passes the E.164 number (not the raw input) to the dev sign-in", async () => {
    mockDev.mockResolvedValue({ ok: true })
    await (await load("development", "123456")).verifyOtp("0 98765 43210", "123456")
    expect(mockDev).toHaveBeenCalledWith("+919876543210", "123456")
  })
  it("production never calls the dev sign-in, even with the dev code", async () => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    await (await load("production", "123456")).verifyOtp("9876543210", "123456")
    expect(mockDev).not.toHaveBeenCalled()
    expect(sb.auth.verifyOtp).toHaveBeenCalled()
  })
  it.each([["expired"], ["invalid"], ["rate limited"], [""]])("Supabase rejecting with %j is always the same bad_code (no oracle)", async (message) => {
    const sb = fakeSupabase()
    sb.auth.verifyOtp.mockResolvedValue({ error: { message, status: 400 } } as never)
    mockServer.mockResolvedValue(sb)
    expect(await (await load("production")).verifyOtp("9876543210", "123456")).toEqual({ ok: false, error: "bad_code" })
  })
  it("brute force: a hundred wrong guesses all get the same answer and none starts a session", async () => {
    const sb = fakeSupabase()
    sb.auth.verifyOtp.mockResolvedValue({ error: { message: "invalid" } } as never)
    mockServer.mockResolvedValue(sb)
    const m = await load("production")
    const results = await Promise.all(Array.from({ length: 100 }, (_, i) => m.verifyOtp("9876543210", String(100000 + i))))
    expect(new Set(results.map((r) => JSON.stringify(r)))).toEqual(new Set(['{"ok":false,"error":"bad_code"}']))
  })
})

describe("signOut edges", () => {
  it("signs out locally even when Supabase reports an error, and still goes home", async () => {
    const sb = fakeSupabase()
    sb.auth.signOut.mockResolvedValue({ error: { message: "already signed out" } } as never)
    mockServer.mockResolvedValue(sb)
    await expect((await load("development", "1")).signOut()).rejects.toThrow("NEXT_REDIRECT:/")
    expect(sb.auth.signOut).toHaveBeenCalledWith({ scope: "local" })
  })
  it("never revokes the user's other devices (global scope)", async () => {
    const sb = fakeSupabase()
    mockServer.mockResolvedValue(sb)
    await expect((await load("production")).signOut()).rejects.toThrow()
    expect(sb.auth.signOut).not.toHaveBeenCalledWith(expect.objectContaining({ scope: "global" }))
    expect(sb.auth.signOut).not.toHaveBeenCalledWith()
  })
})
