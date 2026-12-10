/** @jest-environment node */
import { NextRequest } from "next/server"

const mockClaims = jest.fn()
jest.mock("@supabase/ssr", () => ({
  createServerClient: jest.fn(() => ({ auth: { getClaims: mockClaims } })),
}))

import { AuthRetryableFetchError } from "@supabase/supabase-js"
import { config, proxy } from "../../proxy"

const BASE = "http://localhost:4001"
const run = (path: string, signedIn: boolean, headers: Record<string, string> = {}) => {
  mockClaims.mockResolvedValue({ data: signedIn ? { claims: { sub: "u" } } : null, error: null })
  return proxy(new NextRequest(`${BASE}${path}`, { headers }))
}
const location = (r: Response) => r.headers.get("location")

describe("proxy route protection edges", () => {
  it.each([
    ["/order/"],
    ["/order/property-type/extra/deeper"],
    ["/account/delete"],
    ["/reports/"],
    ["/reports/00000000-0000-4000-8000-000000000001/compass"],
    ["/consultants/meera/schedule/"],
    ["/consultants/meera-sharma/review/x"],
    ["/consultants/a/confirmed"],
  ])("protects %s", async (path) => {
    expect((await run(path, false)).status).toBe(307)
  })
  it.each([
    ["/orders"],
    ["/order-history"],
    ["/accounts"],
    ["/reportsx"],
    ["/consultants/meera/scheduled"],
    ["/consultants/meera/reviews"],
    ["/consultants/meera/other"],
    ["/consultants/schedule"],
    ["/about"],
    ["/api/cron/notifications"],
    ["/api/auth/send-sms"],
  ])("leaves %s public (its own auth applies)", async (path) => {
    expect((await run(path, false)).status).toBe(200)
  })
  it("a signed-in visitor is never bounced from protected pages", async () => {
    for (const p of ["/order/x", "/account", "/reports/1", "/consultants/m/schedule"]) expect((await run(p, true)).status).toBe(200)
  })
  it("keeps a complex query string intact in the return path", async () => {
    const res = await run("/reports/abc?tab=2&q=a%20b&x=%E2%9C%93", false)
    const next = new URL(location(res)!).searchParams.get("next")
    expect(next).toBe("/reports/abc?tab=2&q=a%20b&x=%E2%9C%93")
  })
  it("the return path in the redirect cannot be used to leave the site", async () => {
    const res = await run("//evil.com/order", false)
    // either not protected at all, or redirected with an encoded (harmless) next
    if (res.status === 307) expect(new URL(location(res)!).origin).toBe(BASE)
    else expect(res.status).toBe(200)
  })
})

describe("proxy server actions and sign-in edges", () => {
  it.each(["/order/review", "/reports", "/account"])("never redirects a server action POST on %s (the action checks auth itself)", async (p) => {
    const res = await run(p, false, { "next-action": "abc123" })
    expect(res.status).toBe(200)
    expect(location(res)).toBeNull()
  })
  it.each([
    ["no next", "/sign-in", "/order/property-type"],
    ["relative next", "/sign-in?next=/reports/1?x=2", "/reports/1"],
    ["next to sign-in (loop)", "/sign-in?next=/sign-in", "/order/property-type"],
    ["absolute next", "/sign-in?next=https://evil.com", "/order/property-type"],
    ["protocol-relative next", "/sign-in?next=//evil.com", "/order/property-type"],
    ["backslash next", "/sign-in?next=/%5Cevil.com", "/order/property-type"],
    ["javascript next", "/sign-in?next=javascript:alert(1)", "/order/property-type"],
    ["empty next", "/sign-in?next=", "/order/property-type"],
    ["sign-in subpath", "/sign-in/verify?next=/reports", "/reports"],
  ])("a signed-in visitor on sign-in with %s goes to %s", async (_n, path, dest) => {
    const res = await run(path, true)
    expect(res.status).toBe(307)
    expect(new URL(location(res)!).pathname).toBe(dest)
    expect(new URL(location(res)!).origin).toBe(BASE)
  })
  // BUG: lib/auth/redirect.ts:3 (used at proxy.ts:50) lets "/%09/evil.com" style input through once decoded, because WHATWG URL
  // parsing drops tab/newline: `new URL("/\t/evil.com", base)` is https://evil.com/. Suggested fix: strip /[\t\n\r]/ in safeNext.
  it.failing.each([["%09"], ["%0A"], ["%0D"]])("a signed-in visitor is not redirected off-site by /sign-in?next=/%s/evil.com", async (c) => {
    const res = await run(`/sign-in?next=/${c}/evil.com`, true)
    expect(new URL(location(res)!).origin).toBe(BASE)
  })
  it("an anonymous visitor can use sign-in with any next without being redirected", async () => {
    expect((await run("/sign-in?next=//evil.com", false)).status).toBe(200)
  })
})

describe("proxy auth backend failures", () => {
  const down = (path: string, error: unknown) => {
    mockClaims.mockResolvedValue({ data: null, error })
    return proxy(new NextRequest(`${BASE}${path}`))
  }
  it.each(["/order", "/account", "/reports", "/consultants/m/schedule"])("503 + Retry-After on %s when auth is unreachable", async (p) => {
    const res = await down(p, new AuthRetryableFetchError("network", 0))
    expect(res.status).toBe(503)
    expect(res.headers.get("retry-after")).toBe("5")
    expect(res.headers.get("cache-control")).toBe("no-store")
  })
  it("a 5xx from the auth server counts as unreachable too", async () => {
    expect((await down("/reports", new AuthRetryableFetchError("bad gateway", 502))).status).toBe(503)
  })
  it("a signed-in session wins over a retryable error: no 503", async () => {
    mockClaims.mockResolvedValue({ data: { claims: { sub: "u" } }, error: new AuthRetryableFetchError("x", 0) })
    expect((await proxy(new NextRequest(`${BASE}/reports`))).status).toBe(200)
  })
  it.each([
    ["a plain Error", new Error("jwt expired")],
    ["an AuthApiError-like object", { name: "AuthApiError", status: 401, message: "invalid" }],
    ["a string", "boom"],
  ])("%s is a rejected session: protected pages go to sign-in", async (_n, error) => {
    const res = await down("/reports", error)
    expect(res.status).toBe(307)
    expect(location(res)).toContain("/sign-in?next=%2Freports")
  })
  it("claims without a subject count as signed out", async () => {
    mockClaims.mockResolvedValue({ data: { claims: {} }, error: null })
    expect((await proxy(new NextRequest(`${BASE}/reports`))).status).toBe(307)
    mockClaims.mockResolvedValue({ data: { claims: { sub: "" } }, error: null })
    expect((await proxy(new NextRequest(`${BASE}/reports`))).status).toBe(307)
  })
})

describe("proxy matcher edges", () => {
  const re = new RegExp(`^${config.matcher[0]}$`)
  it.each(["/logo.png", "/a/b/c.svg", "/x.JPG".toLowerCase(), "/favicon.ico", "/_next/static/chunks/a.js", "/_next/image", "/photo.webp"])("skips %s", (p) => {
    expect(re.test(p)).toBe(false)
  })
  it.each(["/", "/reports", "/api/compass", "/sign-in", "/file.pdf", "/_next/data/x.json", "/png", "/a.png/b"])("runs for %s", (p) => {
    expect(re.test(p)).toBe(true)
  })
})
