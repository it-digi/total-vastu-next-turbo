/** @jest-environment node */
import { NextRequest } from "next/server"
import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockAdmin = jest.fn()
const mockUserId = jest.fn()
const mockSms = jest.fn()
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../../lib/supabase/admin", () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }))
jest.mock("../../lib/auth/user", () => ({ getUserId: (...a: unknown[]) => mockUserId(...a) }))
jest.mock("../../lib/notifications/sms", () => ({ getSmsProvider: (...a: unknown[]) => mockSms(...a) }))

import { GET as cron } from "../api/cron/notifications/route"
import { POST as compass } from "../api/compass/route"
import { GET as download } from "../reports/[id]/download/route"

const UUID = "00000000-0000-4000-8000-000000000001"
const realFetch = global.fetch
beforeEach(() => {
  jest.clearAllMocks()
  for (const l of ["error", "warn", "info"] as const) jest.spyOn(console, l).mockImplementation(() => undefined)
})
afterEach(() => {
  global.fetch = realFetch
  delete process.env.CRON_SECRET
})

const upload = (file: File | string | null, field = "image") => {
  const fd = new FormData()
  if (file !== null) fd.set(field, file)
  return new Request("http://x/api/compass", { method: "POST", body: fd })
}
const png = (size = 10, type = "image/png") => new File([new Uint8Array(size)], "c.png", { type })

describe("POST /api/compass", () => {
  it("refuses anonymous callers without calling the AI service", async () => {
    mockUserId.mockResolvedValue(null)
    global.fetch = jest.fn() as never
    expect((await compass(upload(png()))).status).toBe(401)
    expect(global.fetch).not.toHaveBeenCalled()
  })
  it.each([
    ["not multipart", new Request("http://x", { method: "POST", body: "plain" }), 400],
    ["no image field", upload(null), 400],
    ["a string instead of a file", upload("text"), 400],
    ["a non-image file", upload(png(10, "application/pdf")), 400],
    ["an image over 10 MB", upload(png(10 * 1024 * 1024 + 1)), 413],
  ])("rejects %s", async (_n, req, status) => {
    mockUserId.mockResolvedValue("u")
    global.fetch = jest.fn() as never
    expect((await compass(req)).status).toBe(status)
    expect(global.fetch).not.toHaveBeenCalled()
  })
  it("forwards the image and returns the service's answer", async () => {
    mockUserId.mockResolvedValue("u")
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ heading_deg: 56 }), { status: 200 })) as never
    const res = await compass(upload(png()))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ heading_deg: 56 })
  })
  it.each([[422, 422], [404, 404], [500, 502], [503, 502]])("maps upstream %p to %p", async (up, out) => {
    mockUserId.mockResolvedValue("u")
    global.fetch = jest.fn(async () => new Response("{}", { status: up })) as never
    expect((await compass(upload(png()))).status).toBe(out)
  })
  it("reports an unreachable service as 502", async () => {
    mockUserId.mockResolvedValue("u")
    global.fetch = jest.fn(async () => {
      throw Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } })
    }) as never
    const res = await compass(upload(png()))
    expect(res.status).toBe(502)
    expect((await res.json()).error).toContain("ECONNREFUSED")
    global.fetch = jest.fn(async () => {
      throw "weird"
    }) as never
    expect((await compass(upload(png()))).status).toBe(502)
  })
})

describe("GET /api/cron/notifications", () => {
  const call = (auth?: string) => cron(new NextRequest("http://x/api/cron/notifications", { headers: auth ? { authorization: auth } : {} }))

  it("is closed without the secret, with a wrong one, and when no secret is configured", async () => {
    expect((await call()).status).toBe(401)
    process.env.CRON_SECRET = "s3cret"
    expect((await call()).status).toBe(401)
    expect((await call("Bearer wrong!")).status).toBe(401)
    expect((await call("Bearer s3cret-but-longer")).status).toBe(401)
  })
  it("503 when no SMS provider is configured", async () => {
    process.env.CRON_SECRET = "s"
    mockSms.mockImplementation(() => {
      throw new Error("sms_not_configured")
    })
    expect((await call("Bearer s")).status).toBe(503)
  })
  it("500 when the batch cannot be claimed", async () => {
    process.env.CRON_SECRET = "s"
    mockSms.mockReturnValue({ send: jest.fn() })
    mockAdmin.mockReturnValue(fakeSupabase({ rpc: { claim_notification_deliveries: { error: { message: "x" } } } }))
    expect((await call("Bearer s")).status).toBe(500)
  })
  it("sends each delivery, records the outcome, and retries failures later", async () => {
    process.env.CRON_SECRET = "s"
    const send = jest.fn(async (to: string) => {
      if (to === "bad") throw new Error("carrier rejected")
    })
    mockSms.mockReturnValue({ send })
    const admin = fakeSupabase({
      rpc: { claim_notification_deliveries: { data: [
        { delivery_id: "d1", phone: "919", title: "Hi", body: "there" },
        { delivery_id: "d2", phone: "bad", title: "T", body: null },
        { delivery_id: "d3", phone: null, title: "T", body: null },
      ] } },
    })
    mockAdmin.mockReturnValue(admin)
    const res = await call("Bearer s")
    expect(await res.json()).toEqual({ claimed: 3, sent: 1, failed: 2 })
    expect(send).toHaveBeenCalledWith("919", "Hi: there")
    expect(send).toHaveBeenCalledWith("bad", "T")
    expect(admin.rpc).toHaveBeenCalledWith("complete_notification_delivery", { p_id: "d2", p_ok: false, p_error: "carrier rejected" })
    expect(admin.rpc).toHaveBeenCalledWith("complete_notification_delivery", { p_id: "d3", p_ok: false, p_error: "no_phone" })
  })
  it("an empty queue is a quiet success", async () => {
    process.env.CRON_SECRET = "s"
    mockSms.mockReturnValue({ send: jest.fn() })
    mockAdmin.mockReturnValue(fakeSupabase({ rpc: { claim_notification_deliveries: { data: null } } }))
    expect(await (await call("Bearer s")).json()).toEqual({ claimed: 0, sent: 0, failed: 0 })
  })
})

describe("GET /reports/:id/download", () => {
  const get = (id: string, qs = "") => download(new NextRequest(`http://x/reports/${id}/download${qs}`), { params: Promise.resolve({ id }) })
  it("404 for a malformed id without querying", async () => {
    expect((await get("nope")).status).toBe(404)
    expect(mockServer).not.toHaveBeenCalled()
  })
  it("404 when the report has no PDF or is not yours", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: null } } }))
    expect((await get(UUID)).status).toBe(404)
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: { pdf_path: null, title: "t" } } } }))
    expect((await get(UUID)).status).toBe(404)
  })
  it("redirects to a short-lived signed link that is never cached", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: { pdf_path: "o/1.pdf", title: "My Villa #1" } } } }))
    const res = await get(UUID)
    expect(res.status).toBe(302)
    expect(res.headers.get("location")).toBe("https://signed.test/file")
    expect(res.headers.get("cache-control")).toBe("private, no-store")
  })
  it("?dl=1 asks for a download with a safe file name", async () => {
    const sb = fakeSupabase({ tables: { reports: { data: { pdf_path: "o/1.pdf", title: "My Villa #1/x" } } } })
    const sign = jest.fn(async () => ({ data: { signedUrl: "https://s" }, error: null }))
    sb.storage.from.mockReturnValue({ createSignedUrl: sign } as never)
    mockServer.mockResolvedValue(sb)
    await get(UUID, "?dl=1")
    expect(sign).toHaveBeenCalledWith("o/1.pdf", 60, { download: "Vastu-Report-My-Villa-1-x.pdf" })
  })
  it("404 when signing fails", async () => {
    const sb = fakeSupabase({ tables: { reports: { data: { pdf_path: "o/1.pdf", title: "t" } } } })
    sb.storage.from.mockReturnValue({ createSignedUrl: jest.fn(async () => ({ data: null, error: { message: "x" } })) } as never)
    mockServer.mockResolvedValue(sb)
    expect((await get(UUID)).status).toBe(404)
  })
})
