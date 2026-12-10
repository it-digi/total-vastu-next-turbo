/** @jest-environment node */
import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockAdmin = jest.fn()
const mockHeaders = jest.fn()
jest.mock("../supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../supabase/admin", () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }))
jest.mock("next/headers", () => ({ headers: (...a: unknown[]) => mockHeaders(...a) }))
jest.mock("next/navigation", () => ({
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))
jest.mock("react", () => ({ ...jest.requireActual("react"), cache: (fn: unknown) => fn }))

const env = { ...process.env }
beforeEach(() => {
  jest.resetModules()
  jest.clearAllMocks()
  mockHeaders.mockResolvedValue(new Headers())
  for (const l of ["error", "warn", "info"] as const) jest.spyOn(console, l).mockImplementation(() => undefined)
})
afterEach(() => {
  process.env = { ...env }
  jest.restoreAllMocks()
})
const setEnv = (e: Record<string, string | undefined>) => {
  for (const k of ["APP_ENV", "NODE_ENV", "DEV_OTP", "RAZORPAY_KEY_ID", "SMS_PROVIDER"]) delete (process.env as Record<string, unknown>)[k]
  for (const [k, v] of Object.entries(e)) if (v !== undefined) (process.env as Record<string, string>)[k] = v
}

describe("requireSession edges", () => {
  const load = () => import("../auth/user")
  it.each([
    ["no referer", null, "/sign-in?next=%2Freports"],
    ["empty referer", "", "/sign-in?next=%2Freports"],
    ["garbage referer", "not a url", "/sign-in?next=%2Freports"],
    ["a page with a query", "https://tv.test/order/review?step=2&x=a b", "/sign-in?next=%2Forder%2Freview%3Fstep%3D2%26x%3Da%2520b"],
    ["root page", "https://tv.test/", "/sign-in?next=%2F"],
    // the host of the referer is ignored: only its path can ever be returned to (no open redirect through Referer)
    ["a foreign site as referer", "https://evil.com/phish?x=1", "/sign-in?next=%2Fphish%3Fx%3D1"],
    // a non-http referer has a path with no leading slash: the sign-in page's safeNext() then discards it (see next test)
    ["a javascript: referer", "javascript:alert(1)", "/sign-in?next=alert(1)"],
  ])("signed out with %s -> %s", async (_n, referer, to) => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    mockHeaders.mockResolvedValue(new Headers(referer === null ? {} : { referer }))
    const { requireSession } = await load()
    await expect(requireSession()).rejects.toThrow(`NEXT_REDIRECT:${to}`)
  })
  it("a javascript: referer ends up harmless because safeNext rejects a next without a leading slash", async () => {
    const { safeNext } = await import("../auth/redirect")
    expect(safeNext("alert(1)")).toBe("/order/property-type")
  })
  it("returns the user id and never reads headers when signed in", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: "u-1" }))
    const { requireSession } = await load()
    await expect(requireSession()).resolves.toBe("u-1")
    expect(mockHeaders).not.toHaveBeenCalled()
  })
  it("claims without a sub are signed out", async () => {
    const sb = fakeSupabase()
    sb.auth.getClaims.mockResolvedValue({ data: { claims: {} }, error: null } as never)
    mockServer.mockResolvedValue(sb)
    const { getUserId } = await load()
    expect(await getUserId()).toBeNull()
  })
  it("getClaims returning an error (no data) is signed out, not a crash", async () => {
    const sb = fakeSupabase()
    sb.auth.getClaims.mockResolvedValue({ data: null, error: { message: "jwt expired" } } as never)
    mockServer.mockResolvedValue(sb)
    expect(await (await load()).getUserId()).toBeNull()
  })
  it("never trusts getSession (unverified cookie) for identity", async () => {
    const sb = fakeSupabase({ userId: null })
    sb.auth.getSession.mockResolvedValue({ data: { session: { user: { id: "forged" } } } } as never)
    mockServer.mockResolvedValue(sb)
    expect(await (await load()).getUserId()).toBeNull()
  })
})

describe("logger edges", () => {
  it.each([
    ["a string", "just text", { message: "just text" }],
    ["an Error", new Error("boom"), { message: "boom" }],
    ["a Postgrest-style object", { message: "m", code: "P0001", details: "d", hint: "h" }, { message: "m", code: "P0001", details: "d", hint: "h" }],
    ["an object without a message", { code: "X" }, { code: "X" }],
    ["a number", 42, { message: "42" }],
  ])("describes %s in the log entry", async (_n, err, expected) => {
    setEnv({ APP_ENV: "development" })
    const { log } = await import("../logger")
    log.error("s", "m", undefined, err)
    expect((console.error as jest.Mock).mock.calls[0][1]).toEqual({ error: expect.objectContaining(expected) })
  })
  it.each([[undefined], [null]])("an absent error (%s) adds no error field", async (err) => {
    setEnv({ APP_ENV: "development" })
    const { log } = await import("../logger")
    log.error("s", "m", { a: 1 }, err)
    const ctx = (console.error as jest.Mock).mock.calls[0][1]
    expect(ctx).toEqual(err === null ? { a: 1, error: undefined } : { a: 1 })
  })
  it("production lines are single-line JSON with a timestamp, scope and level", async () => {
    setEnv({ APP_ENV: "production" })
    const { log } = await import("../logger")
    log.warn("scope", "multi\nline message", { id: "x" }, new Error("e"))
    const line = (console.warn as jest.Mock).mock.calls[0][0] as string
    expect(line).not.toContain("\n")
    expect(JSON.parse(line)).toMatchObject({ level: "warn", scope: "scope", message: "multi\nline message", id: "x", error: { message: "e" } })
    expect(Date.parse(JSON.parse(line).time)).not.toBeNaN()
  })
  it("a circular context does not take the server down", async () => {
    setEnv({ APP_ENV: "production" })
    const { log } = await import("../logger")
    const a: Record<string, unknown> = {}
    a.self = a
    // JSON.stringify throws on cycles; callers must pass plain ids per the logging standard, but a mistake must not be silent
    expect(() => log.info("s", "m", a)).toThrow(TypeError)
  })
  it.each([
    ["not_authenticated"], ["slot_taken"], ["coupon_invalid"], ["too_late_to_cancel"],
  ])("fail() treats the deliberate code %s as a warning, not an error", async (code) => {
    setEnv({ APP_ENV: "development" })
    const { fail } = await import("../logger")
    fail("t", { message: code })
    expect(console.warn).toHaveBeenCalledTimes(1)
    expect(console.error).not.toHaveBeenCalled()
  })
  it.each([
    ["an Error with a non-code message", new Error("ECONNRESET")],
    ["null", null],
    ["undefined", undefined],
    ["an object with a numeric message", { message: 500 }],
    ["an empty string", ""],
  ])("fail() with %s logs an error and returns the fallback", async (_n, err) => {
    setEnv({ APP_ENV: "development" })
    const { fail } = await import("../logger")
    expect(fail("t", err, "fallback copy")).toBe("fallback copy")
    expect(console.error).toHaveBeenCalledTimes(1)
  })
  it("fail() with a plain string carrying a known code still translates it", async () => {
    setEnv({ APP_ENV: "development" })
    const { fail } = await import("../logger")
    expect(fail("t", "slot_taken")).toMatch(/just booked/)
  })
})

describe("app-env fail-safe edges", () => {
  const load = (e: Record<string, string | undefined>) => {
    setEnv(e)
    jest.resetModules()
    return require("../app-env") as typeof import("../app-env")
  }
  it.each([
    ["Production", "production", "production"],
    ["PRODUCTION", "production", "production"],
    ["prod", "production", "production"],
    ["live", "production", "production"],
    [" production", "production", "production"],
    ["", "production", "production"],
    ["test", "production", "production"],
    ["Development", "development", "development"],
    ["dev", "development", "development"],
    ["", "development", "development"],
    ["", "test", "development"],
  ])("APP_ENV=%j with NODE_ENV=%s resolves to %s (an unknown value falls back safely)", (appEnv, nodeEnv, expected) => {
    const m = load({ APP_ENV: appEnv || undefined, NODE_ENV: nodeEnv })
    expect(m.APP_ENV).toBe(expected)
  })
  it.each(["Production", "prod", "live", " production", ""])("a mistyped APP_ENV=%j on a production build never turns on the dev login", (appEnv) => {
    const m = load({ APP_ENV: appEnv || undefined, NODE_ENV: "production", DEV_OTP: "123456" })
    expect(m.stubServices).toBe(false)
    expect(m.devLoginEnabled).toBe(false)
    expect(m.DEV_OTP).toBeUndefined()
  })
  it.each([
    ["staging", "", false],
    ["staging", "000000", true],
    ["development", "", true], // empty DEV_OTP falls back to the default 123456
    ["production", "999999", false],
  ])("APP_ENV=%s DEV_OTP=%j -> devLoginEnabled=%s", (appEnv, otp, enabled) => {
    expect(load({ APP_ENV: appEnv, NODE_ENV: "production", DEV_OTP: otp || undefined }).devLoginEnabled).toBe(enabled)
  })
})

describe("dev sign-in edges", () => {
  const load = (code = "123456", appEnv = "development") => {
    setEnv({ APP_ENV: appEnv, DEV_OTP: code })
    return import("../auth/dev-auth")
  }
  const wire = (adminOpts: Parameters<typeof fakeSupabase>[0] = { tables: { profiles: { data: null } } }) => {
    const admin = fakeSupabase(adminOpts)
    const server = fakeSupabase()
    mockAdmin.mockReturnValue(admin)
    mockServer.mockResolvedValue(server)
    return { admin, server }
  }
  it.each([[" 123456"], ["123456 "], ["1234567"], ["12345"], [""], ["000000"], ["123456\n"]])("code %j is refused before any user is created", async (code) => {
    const { admin } = wire()
    expect(await (await load()).devSignIn("+919876543210", code)).toEqual({ ok: false })
    expect(mockAdmin).not.toHaveBeenCalled()
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled()
  })
  it("staging without DEV_OTP refuses even a correct-looking code (undefined !== '123456')", async () => {
    setEnv({ APP_ENV: "staging" })
    wire()
    expect(await (await import("../auth/dev-auth")).devSignIn("+919876543210", "123456")).toEqual({ ok: false })
    expect(mockAdmin).not.toHaveBeenCalled()
  })
  it.each([
    ["+919876543210", "919876543210"],
    ["919876543210", "919876543210"],
    ["+91 98765-43210", "919876543210"],
  ])("derives the synthetic identity from the digits of %s", async (phone, digits) => {
    const { admin, server } = wire()
    expect((await (await load()).devSignIn(phone, "123456")).ok).toBe(true)
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ phone: digits, email: `${digits}@dev-login.invalid`, phone_confirm: true, email_confirm: true }))
    expect(server.auth.signInWithPassword).toHaveBeenCalledWith({ email: `${digits}@dev-login.invalid`, password: expect.any(String) })
  })
  it("sets a fresh random throw-away password on every login, and signs in with that same password", async () => {
    const seen: string[] = []
    const m = await load()
    for (let i = 0; i < 3; i++) {
      const { admin, server } = wire({ tables: { profiles: { data: { id: "p1" } } } })
      await m.devSignIn("+919876543210", "123456")
      const set = (admin.auth.admin.updateUserById.mock.calls[0] as unknown[])[1] as { password: string }
      expect((server.auth.signInWithPassword.mock.calls[0] as unknown[])[0]).toMatchObject({ password: set.password })
      seen.push(set.password)
    }
    expect(new Set(seen).size).toBe(3)
    for (const p of seen) expect(p.length).toBeGreaterThanOrEqual(32)
  })
  it("a lookup keyed on a hostile phone can only ever contain digits", async () => {
    const { admin } = wire()
    await (await load()).devSignIn("+91'; drop table profiles;--9876543210", "123456")
    const eq = admin.from.mock.results[0]!.value.calls.find(([n]: [string]) => n === "eq")
    expect(eq[1][1]).toMatch(/^\d+$/)
  })
  it("never logs the password, code, or phone", async () => {
    const { server } = wire()
    server.auth.signInWithPassword.mockResolvedValue({ error: { message: "bad" } } as never)
    await (await load()).devSignIn("+919876543210", "123456")
    const logged = JSON.stringify([(console.error as jest.Mock).mock.calls, (console.warn as jest.Mock).mock.calls, (console.info as jest.Mock).mock.calls])
    expect(logged).not.toContain("123456")
    expect(logged).not.toContain("919876543210")
  })
})

describe("payment provider edges", () => {
  const load = (e: Record<string, string | undefined>) => {
    setEnv(e)
    return import("../payments/provider")
  }
  it.each([
    ["development", undefined], ["development", "rzp_live_x"], ["staging", "rzp_live_x"], ["staging", undefined],
  ])("%s with Razorpay key %j never contacts a gateway (stub)", async (appEnv, key) => {
    const { getPaymentProvider } = await load({ APP_ENV: appEnv, RAZORPAY_KEY_ID: key })
    expect(getPaymentProvider().name).toBe("stub")
  })
  it.each([["rzp_live_abc"], ["x"], [" k "]])("production with key %j refuses to pretend (adapter missing)", async (key) => {
    const { getPaymentProvider } = await load({ APP_ENV: "production", RAZORPAY_KEY_ID: key })
    expect(() => getPaymentProvider()).toThrow("payments_not_configured")
  })
  it.each([[undefined], [""], ["   "], ["\t\n"]])("production with blank key %j is the free stub and says so in the log", async (key) => {
    const { getPaymentProvider } = await load({ APP_ENV: "production", RAZORPAY_KEY_ID: key })
    expect(getPaymentProvider().name).toBe("stub")
    expect(console.warn).toHaveBeenCalled()
  })
  it.each([
    ["id", "00000000-0000-4000-8000-000000000001", "stub_00000000-0000-4000-8000-000000000001"],
    ["empty id", "", "stub_"],
  ])("the stub's provider payment id for %s", async (_n, id, expected) => {
    const { getPaymentProvider } = await load({ APP_ENV: "development" })
    await expect(getPaymentProvider().capture({ id, amountPaise: 0, method: null })).resolves.toEqual({ providerPaymentId: expected, raw: { stub: true } })
  })
  it("the stub accepts a zero amount and no method (free checkout)", async () => {
    const { getPaymentProvider } = await load({ APP_ENV: "development" })
    await expect(getPaymentProvider().capture({ id: "p", amountPaise: 0, method: null })).resolves.toBeTruthy()
  })
})

describe("sms provider edges", () => {
  const load = (e: Record<string, string | undefined>) => {
    setEnv(e)
    return import("../notifications/sms")
  }
  it.each([[undefined], ["stub"], [""], ["msg91"], ["twilio"], ["TWILIO"]])("production with SMS_PROVIDER=%j throws sms_not_configured (never silently stubs)", async (p) => {
    const { getSmsProvider } = await load({ APP_ENV: "production", SMS_PROVIDER: p })
    expect(() => getSmsProvider()).toThrow("sms_not_configured")
  })
  it.each([
    ["+919876543210", "+9198*****"],
    ["+91", "+91*****"],
    ["", "*****"],
    ["12", "12*****"],
  ])("the stub masks the recipient %j as %j in logs", async (to, masked) => {
    const { getSmsProvider } = await load({ APP_ENV: "development" })
    await getSmsProvider().send(to, "hi")
    expect((console.info as jest.Mock).mock.calls[0][1]).toEqual({ to: masked })
  })
  it("the stub never logs the full number", async () => {
    const { getSmsProvider } = await load({ APP_ENV: "staging" })
    await getSmsProvider().send("+919876543210", "otp 123456")
    expect(JSON.stringify((console.info as jest.Mock).mock.calls)).not.toContain("9876543210")
  })
})

describe("supabase admin client edges", () => {
  it.each([[undefined], [""]])("refuses to build without SUPABASE_SECRET_KEY=%j", async (key) => {
    jest.dontMock("../supabase/admin")
    jest.unmock("../supabase/admin")
    setEnv({})
    if (key !== undefined) process.env.SUPABASE_SECRET_KEY = key
    else delete process.env.SUPABASE_SECRET_KEY
    const { createAdminClient } = jest.requireActual("../supabase/admin") as typeof import("../supabase/admin")
    expect(() => createAdminClient()).toThrow("Missing environment variable SUPABASE_SECRET_KEY")
  })
})
