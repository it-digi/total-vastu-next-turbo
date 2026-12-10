/** @jest-environment node */
import { NextRequest } from "next/server"
import { fakeSupabase, query } from "../../test-utils/supabase"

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

/* ---------------------------------------------------------------- compass */
const upload = (file: File) => {
  const fd = new FormData()
  fd.set("image", file)
  return new Request("http://x/api/compass", { method: "POST", body: fd })
}
const img = (size: number, type: string, name = "c.png") => new File([new Uint8Array(size)], name, { type })
const MB10 = 10 * 1024 * 1024

describe("POST /api/compass edges", () => {
  beforeEach(() => mockUserId.mockResolvedValue("u"))
  it.each([
    ["image/png", 1],
    ["image/jpeg", 1],
    ["image/webp", 1],
    ["image/heic", 1],
    ["image/png", MB10], // exactly the limit is allowed
    ["image/png", 0], // empty file: the AI service decides
  ])("forwards a %s of %d bytes", async (type, size) => {
    global.fetch = jest.fn(async () => new Response("{}", { status: 200 })) as never
    expect((await compass(upload(img(size, type)))).status).toBe(200)
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })
  it.each([
    ["application/pdf"],
    ["text/html"],
    ["application/octet-stream"],
    ["video/mp4"],
    [""],
    ["imag/png"],
    ["application/x-image/png"],
  ])("refuses mime type %j", async (type) => {
    global.fetch = jest.fn() as never
    expect((await compass(upload(img(5, type)))).status).toBe(400)
    expect(global.fetch).not.toHaveBeenCalled()
  })
  it.each([[MB10 + 1], [MB10 * 5]])("refuses %d bytes with 413 before calling upstream", async (size) => {
    global.fetch = jest.fn() as never
    expect((await compass(upload(img(size, "image/png")))).status).toBe(413)
    expect(global.fetch).not.toHaveBeenCalled()
  })
  it("a file whose name pretends to be an image but whose type is not, is refused", async () => {
    global.fetch = jest.fn() as never
    expect((await compass(upload(img(5, "text/plain", "compass.png")))).status).toBe(400)
  })
  it("a part sent without any filename is a plain string field, so it is refused", async () => {
    global.fetch = jest.fn() as never
    expect((await compass(upload(img(5, "image/png", "")))).status).toBe(400)
    expect(global.fetch).not.toHaveBeenCalled()
  })
  it("forwards the original filename to the AI service", async () => {
    global.fetch = jest.fn(async () => new Response("{}")) as never
    await compass(upload(img(5, "image/png", "north-wall.png")))
    const body = (global.fetch as jest.Mock).mock.calls[0][1].body as FormData
    expect((body.get("image") as File).name).toBe("north-wall.png")
  })
  it("a hostile filename is passed as data only (never into the URL)", async () => {
    global.fetch = jest.fn(async () => new Response("{}")) as never
    await compass(upload(img(5, "image/png", "../../etc/passwd;rm -rf.png")))
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe("https://ml-api.totalvastu.com/compass")
  })
  it.each([
    [399, 502],
    [400, 400],
    [401, 401],
    [413, 413],
    [429, 429],
    [499, 499],
    [500, 502],
    [504, 502],
  ])("maps an upstream %d to %d", async (up, out) => {
    global.fetch = jest.fn(async () => new Response("{}", { status: up === 399 ? 200 : up })) as never
    if (up === 399) global.fetch = jest.fn(async () => ({ ok: false, status: 399, json: async () => ({}) })) as never
    expect((await compass(upload(img(5, "image/png")))).status).toBe(out)
  })
  it("a 200 with a non-JSON body is reported as an upstream failure, not a crash", async () => {
    global.fetch = jest.fn(async () => new Response("<html>oops</html>", { status: 200 })) as never
    const res = await compass(upload(img(5, "image/png")))
    expect(res.status).toBe(502)
    expect((await res.json()).error).toMatch(/Compass service unreachable/)
  })
  it("a timeout is a 502 with the error name in the message", async () => {
    global.fetch = jest.fn(async () => {
      throw Object.assign(new Error("The operation timed out"), { name: "TimeoutError" })
    }) as never
    const res = await compass(upload(img(5, "image/png")))
    expect(res.status).toBe(502)
    expect((await res.json()).error).toContain("timed out")
  })
  it("a non-Error rejection does not crash the handler", async () => {
    global.fetch = jest.fn(async () => {
      throw "weird"
    }) as never
    expect((await compass(upload(img(5, "image/png")))).status).toBe(502)
  })
  it("an anonymous caller is refused before the body is even parsed", async () => {
    mockUserId.mockResolvedValue(null)
    const req = upload(img(5, "image/png"))
    const spy = jest.spyOn(req, "formData")
    expect((await compass(req)).status).toBe(401)
    expect(spy).not.toHaveBeenCalled()
  })
  it("empty-string user id counts as signed out", async () => {
    mockUserId.mockResolvedValue("")
    expect((await compass(upload(img(5, "image/png")))).status).toBe(401)
  })
  it("a JSON content type is a 400, not a crash", async () => {
    const req = new Request("http://x", { method: "POST", body: "{}", headers: { "content-type": "application/json" } })
    expect((await compass(req)).status).toBe(400)
  })
})

describe("compass service URL", () => {
  afterEach(() => {
    delete process.env.AI_API_URL
    jest.resetModules()
  })
  it.each([
    ["https://ai.example/", "https://ai.example/compass"],
    ["https://ai.example////", "https://ai.example/compass"],
    ["http://localhost:8000", "http://localhost:8000/compass"],
    ["", "https://ml-api.totalvastu.com/compass"],
  ])("AI_API_URL %j -> %s", async (env, url) => {
    process.env.AI_API_URL = env
    jest.resetModules()
    const { POST } = await import("../api/compass/route")
    global.fetch = jest.fn(async () => new Response("{}")) as never
    await POST(upload(img(5, "image/png")))
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe(url)
  })
})

/* ------------------------------------------------------------------- cron */
const cronReq = (auth?: string) => new NextRequest("http://x/api/cron/notifications", { headers: auth === undefined ? {} : { authorization: auth } })
const delivery = (over: Record<string, unknown> = {}) => ({ delivery_id: "d1", phone: "+919876543210", title: "Slot booked", body: "Tomorrow 10:00", ...over })

function adminWith(batch: unknown[] | null, claimError?: unknown) {
  const sb = fakeSupabase()
  sb.rpc.mockImplementation(((name: string) => (name === "claim_notification_deliveries" ? query({ data: batch, error: claimError ?? null }) : query({}))) as never)
  mockAdmin.mockReturnValue(sb)
  return sb
}

describe("GET /api/cron/notifications authorisation edges", () => {
  it.each([
    ["no secret configured and no header", undefined, undefined],
    ["no secret configured, header is 'Bearer undefined'", undefined, "Bearer undefined"],
    ["no secret configured, header is 'Bearer '", undefined, "Bearer "],
    ["empty secret configured, header is 'Bearer '", "", "Bearer "],
    ["no header", "s3cret", undefined],
    ["empty header", "s3cret", ""],
    ["secret without the Bearer scheme", "s3cret", "s3cret"],
    ["lower-case scheme", "s3cret", "bearer s3cret"],
    ["Basic scheme", "s3cret", "Basic s3cret"],
    ["wrong secret of the same length", "s3cret", "Bearer s3creT"],
    ["wrong secret, shorter", "s3cret", "Bearer s3cre"],
    ["wrong secret, longer", "s3cret", "Bearer s3crets"],
    ["inner space", "s3cret", "Bearer s3 cret"],
    ["double Bearer", "s3cret", "Bearer Bearer s3cret"],
    ["non-ASCII look-alike", "s3cret", "Bearer s3crét"],
  ])("401 for %s, without touching SMS or the database", async (_n, secret, header) => {
    if (secret !== undefined) process.env.CRON_SECRET = secret
    const res = await cron(cronReq(header))
    expect(res.status).toBe(401)
    expect(mockSms).not.toHaveBeenCalled()
    expect(mockAdmin).not.toHaveBeenCalled()
  })
  it("a 64 character secret works", async () => {
    process.env.CRON_SECRET = "k".repeat(64)
    mockSms.mockReturnValue({ send: jest.fn() })
    adminWith([])
    expect((await cron(cronReq(`Bearer ${"k".repeat(64)}`))).status).toBe(200)
  })
})

describe("GET /api/cron/notifications delivery edges", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "s"
  })
  const run = () => cron(cronReq("Bearer s"))

  it("claims at most 50 SMS deliveries per run", async () => {
    mockSms.mockReturnValue({ send: jest.fn() })
    const sb = adminWith([])
    await run()
    expect(sb.rpc).toHaveBeenCalledWith("claim_notification_deliveries", { p_channel: "sms", p_limit: 50 })
  })
  it.each([
    ["an empty queue", []],
    ["a null queue", null],
  ])("%s reports zeros", async (_n, batch) => {
    mockSms.mockReturnValue({ send: jest.fn() })
    adminWith(batch)
    const res = await run()
    expect(await res.json()).toEqual({ claimed: 0, sent: 0, failed: 0 })
  })
  it.each([
    ["title and body are joined", { title: "T", body: "B" }, "T: B"],
    ["null body sends the title alone", { title: "T", body: null }, "T"],
    ["empty body sends the title alone", { title: "T", body: "" }, "T"],
    ["unicode", { title: "सत्र", body: "कल 10:00" }, "सत्र: कल 10:00"],
  ])("SMS text: %s", async (_n, over, text) => {
    const send = jest.fn()
    mockSms.mockReturnValue({ send })
    adminWith([delivery(over)])
    await run()
    expect(send).toHaveBeenCalledWith("+919876543210", text)
  })
  it.each([
    ["null", null],
    ["empty", ""],
    ["undefined", undefined],
  ])("a delivery with %s phone fails with no_phone, is never sent, and is still completed", async (_n, phone) => {
    const send = jest.fn()
    mockSms.mockReturnValue({ send })
    const sb = adminWith([delivery({ phone })])
    expect(await (await run()).json()).toEqual({ claimed: 1, sent: 0, failed: 1 })
    expect(send).not.toHaveBeenCalled()
    expect(sb.rpc).toHaveBeenCalledWith("complete_notification_delivery", { p_id: "d1", p_ok: false, p_error: "no_phone" })
  })
  it("one failing delivery does not stop the rest, and each is completed with its own outcome", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("provider 500"))
      .mockResolvedValueOnce(undefined)
    mockSms.mockReturnValue({ send })
    const sb = adminWith([delivery({ delivery_id: "a" }), delivery({ delivery_id: "b" }), delivery({ delivery_id: "c" })])
    expect(await (await run()).json()).toEqual({ claimed: 3, sent: 2, failed: 1 })
    const completions = sb.rpc.mock.calls.filter(([n]) => n === "complete_notification_delivery").map(([, a]) => a)
    expect(completions).toEqual([
      { p_id: "a", p_ok: true, p_error: undefined },
      { p_id: "b", p_ok: false, p_error: "provider 500" },
      { p_id: "c", p_ok: true, p_error: undefined },
    ])
  })
  it("a provider that rejects with a non-Error gets the generic reason", async () => {
    mockSms.mockReturnValue({ send: jest.fn().mockRejectedValue("kaboom") })
    const sb = adminWith([delivery()])
    await run()
    expect(sb.rpc).toHaveBeenCalledWith("complete_notification_delivery", { p_id: "d1", p_ok: false, p_error: "send_failed" })
  })
  it("deliveries are sent one at a time, in claim order", async () => {
    const order: string[] = []
    mockSms.mockReturnValue({
      send: jest.fn(async (_to: string, text: string) => {
        order.push(`start ${text}`)
        await new Promise((r) => setTimeout(r, 1))
        order.push(`end ${text}`)
      }),
    })
    adminWith([delivery({ title: "1", body: "" }), delivery({ delivery_id: "d2", title: "2", body: "" })])
    await run()
    expect(order).toEqual(["start 1", "end 1", "start 2", "end 2"])
  })
  it("503 when the SMS provider is not configured, before claiming anything", async () => {
    mockSms.mockImplementation(() => {
      throw new Error("sms_not_configured")
    })
    const res = await run()
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: "sms_not_configured" })
    expect(mockAdmin).not.toHaveBeenCalled()
  })
  it("500 when claiming fails, with no internals in the body", async () => {
    mockSms.mockReturnValue({ send: jest.fn() })
    adminWith(null, { message: "relation \"notification_deliveries\" does not exist" })
    const res = await run()
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).toBe('{"error":"claim_failed"}')
  })
})

/* --------------------------------------------------------------- download */
function storageClient(report: unknown, signed: { data?: unknown; error?: unknown } = { data: { signedUrl: "https://signed.test/f?token=1" } }) {
  const createSignedUrl = jest.fn(async () => ({ data: null, error: null, ...signed }))
  const sb = fakeSupabase({ tables: { reports: { data: report } } })
  sb.storage.from.mockReturnValue({ createSignedUrl } as never)
  mockServer.mockResolvedValue(sb)
  return { sb, createSignedUrl }
}
const dl = (id: string, qs = "") => download(new NextRequest(`http://x/reports/${id}/download${qs}`), { params: Promise.resolve({ id }) })

describe("GET /reports/[id]/download edges", () => {
  it.each([[""], ["abc"], ["1"], [UUID + "x"], ["../" + UUID], ["' OR 1=1 --"], [UUID.replace(/-/g, "")]])("404 for id %j without querying the database", async (id) => {
    const res = await dl(id)
    expect(res.status).toBe(404)
    expect(mockServer).not.toHaveBeenCalled()
  })
  it("accepts an upper-case uuid", async () => {
    storageClient({ pdf_path: "u/r.pdf", title: "T" })
    expect((await dl(UUID.toUpperCase())).status).toBe(302)
  })
  it.each([
    ["no report row (not delivered or not the caller's)", null],
    ["a report without a pdf path", { pdf_path: null, title: "T" }],
    ["an empty pdf path", { pdf_path: "", title: "T" }],
  ])("404 for %s", async (_n, report) => {
    const { createSignedUrl } = storageClient(report)
    expect((await dl(UUID)).status).toBe(404)
    expect(createSignedUrl).not.toHaveBeenCalled()
  })
  it("404 when signing fails or returns nothing", async () => {
    storageClient({ pdf_path: "u/r.pdf", title: "T" }, { error: { message: "Object not found" } })
    expect((await dl(UUID)).status).toBe(404)
    storageClient({ pdf_path: "u/r.pdf", title: "T" }, { data: null })
    expect((await dl(UUID)).status).toBe(404)
  })
  it("redirects to the signed URL for 60 seconds, privately and uncached", async () => {
    const { createSignedUrl } = storageClient({ pdf_path: "u/r.pdf", title: "T" })
    const res = await dl(UUID)
    expect(res.status).toBe(302)
    expect(res.headers.get("location")).toBe("https://signed.test/f?token=1")
    expect(res.headers.get("cache-control")).toBe("private, no-store")
    expect(createSignedUrl).toHaveBeenCalledWith("u/r.pdf", 60, undefined)
  })
  it.each([
    ["dl=1 asks for an attachment", "?dl=1", true],
    ["dl=true does not", "?dl=true", false],
    ["dl=0 does not", "?dl=0", false],
    ["dl= does not", "?dl=", false],
    ["no dl does not", "", false],
    ["dl=1&dl=0 uses the first value", "?dl=1&dl=0", true],
  ])("%s", async (_n, qs, attachment) => {
    const { createSignedUrl } = storageClient({ pdf_path: "u/r.pdf", title: "T" })
    await dl(UUID, qs)
    const opts = (createSignedUrl.mock.calls[0] as unknown[])[2]
    expect(Boolean(opts)).toBe(attachment)
  })
  it.each([
    ["Villa Sector 70", "Vastu-Report-Villa-Sector-70.pdf"],
    ["../../etc/passwd", "Vastu-Report--etc-passwd.pdf"],
    ['a"b\r\nSet-Cookie: x=1', "Vastu-Report-a-b-Set-Cookie-x-1.pdf"],
    ["Plot #7 / Phase-2", "Vastu-Report-Plot-7-Phase-2.pdf"],
    ["", "Vastu-Report-.pdf"],
    ["मेरा घर", "Vastu-Report--.pdf"],
    ["emoji 🏠", "Vastu-Report-emoji-.pdf"],
  ])("filename for title %j has no header-breaking characters", async (title, filename) => {
    const { createSignedUrl } = storageClient({ pdf_path: "u/r.pdf", title })
    await dl(UUID, "?dl=1")
    const opts = (createSignedUrl.mock.calls[0] as unknown[])[2] as { download: string }
    expect(opts.download).toBe(filename)
    expect(opts.download).toMatch(/^[\w.-]+$/)
  })
})
