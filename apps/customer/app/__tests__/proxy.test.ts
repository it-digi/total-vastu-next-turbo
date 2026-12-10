/** @jest-environment node */
import { NextRequest } from "next/server"

const mockClaims = jest.fn()
jest.mock("@supabase/ssr", () => ({
  createServerClient: jest.fn((_u: string, _k: string, opts: { cookies: { getAll: () => unknown; setAll: (c: unknown[], h: Record<string, string>) => void } }) => {
    opts.cookies.getAll()
    opts.cookies.setAll([{ name: "sb", value: "v", options: {} }], { "Cache-Control": "private, no-store" })
    return { auth: { getClaims: mockClaims } }
  }),
}))

import { AuthRetryableFetchError } from "@supabase/supabase-js"
import { config, proxy } from "../../proxy"

const run = (path: string, signedIn: boolean) => {
  mockClaims.mockResolvedValue({ data: signedIn ? { claims: { sub: "u" } } : null, error: null })
  return proxy(new NextRequest(`http://localhost:4001${path}`))
}

describe("proxy", () => {
  it.each(["/order/floor-plan", "/order", "/account", "/reports", "/reports/abc", "/consultants/meera/schedule", "/consultants/meera/review", "/consultants/meera/confirmed"])(
    "sends an anonymous visitor from %s to sign-in and remembers where they were going",
    async (path) => {
      const res = await run(`${path}?x=1`, false)
      expect(res.status).toBe(307)
      expect(res.headers.get("location")).toBe(`http://localhost:4001/sign-in?next=${encodeURIComponent(`${path}?x=1`)}`)
    },
  )
  it.each(["/", "/consultants", "/consultants/meera", "/sign-in", "/api/compass"])("lets an anonymous visitor reach %s", async (path) => {
    expect((await run(path, false)).status).toBe(200)
  })
  it("a signed-in visitor on sign-in goes to ?next, or the order start when it is unsafe", async () => {
    expect((await run("/sign-in?next=/reports", true)).headers.get("location")).toBe("http://localhost:4001/reports")
    expect((await run("/sign-in?next=//evil.com", true)).headers.get("location")).toBe("http://localhost:4001/order/property-type")
  })
  it("a signed-in visitor passes through protected pages", async () => {
    expect((await run("/reports", true)).status).toBe(200)
  })
  it("never caches a response that carries a refreshed session cookie", async () => {
    expect((await run("/reports", true)).headers.get("cache-control")).toBe("private, no-store")
    expect((await run("/reports", false)).headers.get("cache-control")).toBe("private, no-store")
    expect((await run("/sign-in", true)).headers.get("cache-control")).toBe("private, no-store")
  })
  describe("when the auth server is unreachable", () => {
    const down = (path: string) => {
      mockClaims.mockResolvedValue({ data: null, error: new AuthRetryableFetchError("fetch failed", 0) })
      return proxy(new NextRequest(`http://localhost:4001${path}`))
    }
    it("asks to retry instead of signing the visitor out of a protected page", async () => {
      const res = await down("/reports")
      expect(res.status).toBe(503)
      expect(res.headers.get("retry-after")).toBe("5")
      expect(res.headers.get("location")).toBeNull()
    })
    it("still serves public pages", async () => {
      expect((await down("/consultants")).status).toBe(200)
      expect((await down("/sign-in")).status).toBe(200)
    })
    it("a rejected session (not a network error) still goes to sign-in", async () => {
      mockClaims.mockResolvedValue({ data: null, error: { name: "AuthApiError", status: 400 } })
      expect((await proxy(new NextRequest("http://localhost:4001/reports"))).status).toBe(307)
    })
  })
  it("does not run for static assets", () => {
    const re = new RegExp(`^${config.matcher[0]}$`)
    expect(re.test("/logo.png")).toBe(false)
    expect(re.test("/_next/static/x.js")).toBe(false)
    expect(re.test("/reports")).toBe(true)
  })
})
