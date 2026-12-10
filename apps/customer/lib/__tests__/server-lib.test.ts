import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockAdmin = jest.fn()
jest.mock("../supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../supabase/admin", () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }))
jest.mock("next/navigation", () => ({
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))
jest.mock("react", () => ({ ...jest.requireActual("react"), cache: (fn: unknown) => fn }))

const env = { ...process.env }
beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, "error").mockImplementation(() => undefined)
  jest.spyOn(console, "warn").mockImplementation(() => undefined)
  jest.spyOn(console, "info").mockImplementation(() => undefined)
})
afterEach(() => {
  process.env = { ...env }
  jest.resetModules()
})

describe("auth/user", () => {
  it("getUserId returns the verified subject, or null when signed out", async () => {
    const { getUserId } = await import("../auth/user")
    mockServer.mockResolvedValue(fakeSupabase({ userId: "u-9" }))
    expect(await getUserId()).toBe("u-9")
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    expect(await getUserId()).toBeNull()
  })
  it("requireUserId sends a signed-out visitor to sign-in with the return path", async () => {
    const { requireUserId } = await import("../auth/user")
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    await expect(requireUserId("/reports")).rejects.toThrow("NEXT_REDIRECT:/sign-in?next=%2Freports")
    mockServer.mockResolvedValue(fakeSupabase({ userId: "u-1" }))
    await expect(requireUserId("/reports")).resolves.toBe("u-1")
  })
})

describe("payments provider", () => {
  it("is the stub outside production and captures instantly", async () => {
    process.env.APP_ENV = "development"
    const { getPaymentProvider } = await import("../payments/provider")
    const p = getPaymentProvider()
    expect(p.name).toBe("stub")
    await expect(p.capture({ id: "p1", amountPaise: 100, method: "upi" })).resolves.toEqual({ providerPaymentId: "stub_p1", raw: { stub: true } })
  })
  it("checks out for free in production while there is no Razorpay key", async () => {
    process.env.APP_ENV = "production"
    for (const key of [undefined, "", "  "]) {
      jest.resetModules()
      if (key === undefined) delete process.env.RAZORPAY_KEY_ID
      else process.env.RAZORPAY_KEY_ID = key
      const { getPaymentProvider } = await import("../payments/provider")
      expect(getPaymentProvider().name).toBe("stub")
    }
  })
  it("does not give anything away once a Razorpay key is set (adapter not built yet)", async () => {
    process.env.APP_ENV = "production"
    process.env.RAZORPAY_KEY_ID = "rzp_test_x"
    jest.resetModules()
    const { getPaymentProvider } = await import("../payments/provider")
    expect(() => getPaymentProvider()).toThrow("payments_not_configured")
    delete process.env.RAZORPAY_KEY_ID
  })
})

describe("sms provider", () => {
  it("logs instead of sending outside production, masking the number", async () => {
    process.env.APP_ENV = "development"
    const { getSmsProvider } = await import("../notifications/sms")
    await getSmsProvider().send("+919876543210", "hello")
    expect(console.info).toHaveBeenCalledWith("[sms.stub] hello", { to: "+9198*****" })
  })
  it("is not configured in production", async () => {
    process.env.APP_ENV = "production"
    process.env.SMS_PROVIDER = "msg91"
    const { getSmsProvider } = await import("../notifications/sms")
    expect(() => getSmsProvider()).toThrow("sms_not_configured")
  })
})

describe("supabase env and clients", () => {
  it("reads the public config and fails loudly when it is missing", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://sb.test"
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "pub"
    const m = await import("../supabase/env")
    expect([m.SUPABASE_URL, m.SUPABASE_PUBLISHABLE_KEY]).toEqual(["http://sb.test", "pub"])
    jest.resetModules()
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    await expect(import("../supabase/env")).rejects.toThrow("Missing environment variable NEXT_PUBLIC_SUPABASE_URL")
  })
})

describe("logger", () => {
  it("fail() logs rejections as warnings and the rest as errors, returning customer copy", async () => {
    process.env.APP_ENV = "development"
    const { fail } = await import("../logger")
    expect(fail("t", { message: "slot_taken" })).toMatch(/just booked/)
    expect(console.warn).toHaveBeenCalled()
    expect(fail("t", new Error("db down"))).toBe("Something went wrong. Please try again.")
    expect(console.error).toHaveBeenCalled()
    expect(fail("t", "plain string", "fallback")).toBe("fallback")
  })
  it("prints one JSON line in production", async () => {
    process.env.APP_ENV = "production"
    const { log } = await import("../logger")
    log.info("scope", "msg", { a: 1 })
    expect(JSON.parse((console.info as jest.Mock).mock.calls[0][0])).toMatchObject({ level: "info", scope: "scope", message: "msg", a: 1 })
  })
})

describe("dev sign-in", () => {
  const load = async (appEnv: string) => {
    process.env.APP_ENV = appEnv
    process.env.DEV_OTP = "123456"
    return import("../auth/dev-auth")
  }

  it("is unreachable in production and with a wrong code", async () => {
    expect(await (await load("production")).devSignIn("+919876543210", "123456")).toEqual({ ok: false })
    jest.resetModules()
    expect(await (await load("development")).devSignIn("+919876543210", "000000")).toEqual({ ok: false })
    expect(mockAdmin).not.toHaveBeenCalled()
  })

  it("creates a new user, then signs in with the throw-away password", async () => {
    const admin = fakeSupabase({ tables: { profiles: { data: null } } })
    const server = fakeSupabase()
    mockAdmin.mockReturnValue(admin)
    mockServer.mockResolvedValue(server)
    expect(await (await load("development")).devSignIn("+919876543210", "123456")).toEqual({ ok: true })
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ phone: "919876543210", email: "919876543210@dev-login.invalid" }))
    expect(server.auth.signInWithPassword).toHaveBeenCalled()
  })

  it("updates an existing profile's login instead of creating a duplicate", async () => {
    const admin = fakeSupabase({ tables: { profiles: { data: { id: "p1" } } } })
    mockAdmin.mockReturnValue(admin)
    mockServer.mockResolvedValue(fakeSupabase())
    expect((await (await load("development")).devSignIn("+919876543210", "123456")).ok).toBe(true)
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("p1", expect.objectContaining({ email_confirm: true }))
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled()
  })

  it.each([
    ["profile lookup fails", { tables: { profiles: { error: { message: "no schema" } } } }, undefined],
    ["update fails", { tables: { profiles: { data: { id: "p1" } } } }, "updateUserById"],
    ["create fails", { tables: { profiles: { data: null } } }, "createUser"],
  ])("fails closed when %s", async (_n, opts, failing) => {
    const admin = fakeSupabase(opts as never)
    if (failing) (admin.auth.admin as Record<string, jest.Mock>)[failing]!.mockResolvedValue({ error: { message: "x" } })
    mockAdmin.mockReturnValue(admin)
    mockServer.mockResolvedValue(fakeSupabase())
    expect(await (await load("development")).devSignIn("+919876543210", "123456")).toEqual({ ok: false })
  })

  it("reports a failed password sign-in", async () => {
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: null } } }))
    const server = fakeSupabase()
    server.auth.signInWithPassword.mockResolvedValue({ error: { message: "bad" } })
    mockServer.mockResolvedValue(server)
    expect(await (await load("development")).devSignIn("+919876543210", "123456")).toEqual({ ok: false })
  })
})
