/** @jest-environment node */
import { fakeSupabase, query } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockAdmin = jest.fn()
const mockProvider = jest.fn()
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../../lib/supabase/admin", () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }))
jest.mock("../../lib/payments/provider", () => ({ getPaymentProvider: (...a: unknown[]) => mockProvider(...a) }))
jest.mock("next/headers", () => ({ headers: async () => new Headers() }))
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }))
jest.mock("next/navigation", () => ({
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))

import { revalidatePath } from "next/cache"
import { deleteAccount } from "../account/actions"
import { cancelBooking, holdSlot } from "../consultants/actions"
import { saveCustomerName, saveLocation, saveOrderDetails } from "../order/actions"
import { payNow, quoteCheckout } from "../payments/actions"
import { askQuestion } from "../reports/actions"

const UUID = "00000000-0000-4000-8000-000000000001"
const CODE_COPY: Record<string, RegExp> = {
  slot_taken: /just booked/,
  slot_not_offered: /isn't available/,
  slot_out_of_range: /no longer bookable/,
  too_many_holds: /several unpaid/,
  too_late_to_cancel: /starts too soon/,
  coupon_invalid: /coupon/i,
  order_not_payable: /can no longer be paid/,
  booking_not_payable: /hold has expired/,
  order_incomplete: /floor plan/,
  payments_not_configured: /aren't available/,
  not_authenticated: /sign in/,
}

beforeEach(() => {
  jest.clearAllMocks()
  for (const l of ["error", "warn", "info"] as const) jest.spyOn(console, l).mockImplementation(() => undefined)
})
afterEach(() => jest.restoreAllMocks())

describe("holdSlot input validation", () => {
  const ok = { consultantId: UUID, startsAt: "2026-05-01T10:00:00Z" }
  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a string", "slot"],
    ["an array", []],
    ["empty object", {}],
    ["consultantId not a uuid", { ...ok, consultantId: "meera" }],
    ["consultantId SQL injection", { ...ok, consultantId: `${UUID}'; DROP TABLE bookings;--` }],
    ["consultantId with trailing space", { ...ok, consultantId: `${UUID} ` }],
    ["consultantId a number", { ...ok, consultantId: 1 }],
    ["startsAt without a timezone offset", { ...ok, startsAt: "2026-05-01T10:00:00" }],
    ["startsAt date only", { ...ok, startsAt: "2026-05-01" }],
    ["startsAt epoch number", { ...ok, startsAt: 1_777_000_000_000 }],
    ["startsAt empty", { ...ok, startsAt: "" }],
    ["startsAt impossible month", { ...ok, startsAt: "2026-13-01T10:00:00Z" }],
    ["startsAt impossible day", { ...ok, startsAt: "2026-02-30T10:00:00Z" }],
    ["startsAt huge string", { ...ok, startsAt: "2026-05-01T10:00:00Z".padEnd(10_000, "0") }],
    ["startsAt missing", { consultantId: UUID }],
  ])("refuses %s before any session or database access", async (_n, raw) => {
    expect(await holdSlot(raw)).toEqual({ error: "Invalid slot." })
    expect(mockServer).not.toHaveBeenCalled()
  })
  it.each(["2026-05-01T10:00:00Z", "2026-05-01T15:30:00+05:30", "2026-05-01T10:00:00-08:00", "2026-05-01T10:00:00.123Z"])("accepts %s", async (startsAt) => {
    const sb = fakeSupabase({ rpc: { create_booking: { data: { id: "b1" } } } })
    mockServer.mockResolvedValue(sb)
    expect(await holdSlot({ consultantId: UUID, startsAt })).toEqual({ bookingId: "b1" })
    expect(sb.rpc).toHaveBeenCalledWith("create_booking", expect.objectContaining({ p_starts_at: startsAt }))
  })
  it("ignores extra fields a hostile client adds (price, order) instead of forwarding them", async () => {
    const sb = fakeSupabase({ rpc: { create_booking: { data: { id: "b1" } } } })
    mockServer.mockResolvedValue(sb)
    await holdSlot({ ...ok, fee_paise: 1, p_order: "someone-elses-order", status: "confirmed" })
    const args = sb.rpc.mock.calls[0]![1] as Record<string, unknown>
    expect(Object.keys(args).sort()).toEqual(["p_consultant", "p_order", "p_starts_at"])
    expect(args.p_order).toBeUndefined() // only the caller's own delivered order (RLS) is ever attached
  })
  it("attaches the newest delivered order of the caller", async () => {
    const sb = fakeSupabase({ tables: { orders: { data: { id: "ord-9" } } }, rpc: { create_booking: { data: { id: "b1" } } } })
    mockServer.mockResolvedValue(sb)
    await holdSlot(ok)
    expect(sb.rpc).toHaveBeenCalledWith("create_booking", { p_consultant: UUID, p_starts_at: ok.startsAt, p_order: "ord-9" })
    const calls = sb.from.mock.results[0]!.value.calls
    expect(calls).toContainEqual(["eq", ["status", "delivered"]])
    expect(calls).toContainEqual(["limit", [1]])
  })
  it.each(Object.entries(CODE_COPY))("translates %s", async (code, copy) => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_booking: { error: { message: `P0001 ${code}` } } } }))
    const r = await holdSlot(ok)
    expect(r.bookingId).toBeUndefined()
    expect(r.error).toMatch(copy)
  })
  it.each([
    ["unknown DB error", { error: { message: "connection reset by peer" } }],
    ["error without message", { error: {} }],
    ["no row and no error", { data: null }],
  ])("a %s becomes generic copy and leaks nothing", async (_n, result) => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_booking: result } }))
    const r = await holdSlot(ok)
    expect(r).toEqual({ error: "Something went wrong. Please try again." })
  })
  it("a double submit is serialised by the database: the loser sees slot_taken, the winner a booking", async () => {
    const sb = fakeSupabase()
    sb.rpc.mockReturnValueOnce(query({ data: { id: "b1" } })).mockReturnValueOnce(query({ error: { message: "slot_taken" } }))
    mockServer.mockResolvedValue(sb)
    const [a, b] = await Promise.all([holdSlot(ok), holdSlot(ok)])
    expect(a).toEqual({ bookingId: "b1" })
    expect(b.error).toMatch(/just booked/)
  })
})

describe("cancelBooking edges", () => {
  it.each([[""], ["abc"], [null], [undefined], [42], [`${UUID}; DROP`], ["../" + UUID]])("refuses booking id %j without the database", async (id) => {
    expect(await cancelBooking(id as never)).toEqual({ error: "Invalid booking." })
    expect(mockServer).not.toHaveBeenCalled()
  })
  it("refreshes the reports list on success and not on failure", async () => {
    mockServer.mockResolvedValue(fakeSupabase())
    expect(await cancelBooking(UUID)).toEqual({ ok: true })
    expect(revalidatePath).toHaveBeenCalledWith("/reports")
    jest.mocked(revalidatePath).mockClear()
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { cancel_booking: { error: { message: "too_late_to_cancel" } } } }))
    const r = await cancelBooking(UUID)
    expect(r.error).toMatch(/starts too soon/)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
  it("cancelling twice: the second attempt reports the database's answer, not success", async () => {
    const sb = fakeSupabase()
    sb.rpc.mockReturnValueOnce(query({})).mockReturnValueOnce(query({ error: { message: "booking not found or already cancelled" } }))
    mockServer.mockResolvedValue(sb)
    expect(await cancelBooking(UUID)).toEqual({ ok: true })
    expect((await cancelBooking(UUID)).error).toBeTruthy()
  })
  it("a signed-out caller is sent to sign-in and the database is never queried", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    await expect(cancelBooking(UUID)).rejects.toThrow("NEXT_REDIRECT:/sign-in?next=%2Freports")
  })
})

describe("quoteCheckout / payNow input validation", () => {
  const ok = { purpose: "report_order", ref: UUID }
  it.each([
    ["null", null],
    ["unknown purpose", { ...ok, purpose: "donation" }],
    ["purpose casing", { ...ok, purpose: "REPORT_ORDER" }],
    ["ref not a uuid", { ...ok, ref: "123" }],
    ["ref missing", { purpose: "report_order" }],
    ["coupon over 32 characters", { ...ok, coupon: "X".repeat(33) }],
    ["coupon not a string", { ...ok, coupon: 50 }],
    ["unknown method", { ...ok, method: "cash" }],
    ["method wallet", { ...ok, method: "wallet" }],
    ["method not a string", { ...ok, method: ["upi"] }],
  ])("refuses %s", async (_n, raw) => {
    expect(await quoteCheckout(raw)).toEqual({ error: "Invalid request." })
    expect(await payNow(raw)).toEqual({ error: "Invalid request." })
    expect(mockServer).not.toHaveBeenCalled()
    expect(mockAdmin).not.toHaveBeenCalled()
  })
  it.each([
    ["no coupon", undefined, undefined],
    ["empty coupon", "", undefined],
    ["whitespace coupon", "    ", undefined],
    ["padded coupon", "  SAVE10 ", "SAVE10"],
    ["32 character coupon", "A".repeat(32), "A".repeat(32)],
    ["unicode coupon", "दिवाली", "दिवाली"],
    ["SQL-looking coupon (passed as a bound parameter)", "' OR 1=1 --", "' OR 1=1 --"],
    ["lowercase coupon is not altered (the database decides)", "save10", "save10"],
  ])("quote: %s -> p_coupon %j", async (_n, coupon, expected) => {
    const sb = fakeSupabase({ rpc: { quote_checkout: { data: [{ base_paise: 100, discount_paise: 0, total_paise: 100 }] } } })
    mockServer.mockResolvedValue(sb)
    await quoteCheckout({ ...ok, coupon })
    expect(sb.rpc).toHaveBeenCalledWith("quote_checkout", { p_purpose: "report_order", p_ref: UUID, p_coupon: expected })
  })
  it.each([
    ["discount larger than price (total clamped by SQL)", { base_paise: 100, discount_paise: 500, total_paise: 0 }],
    ["100% coupon", { base_paise: 299900, discount_paise: 299900, total_paise: 0 }],
    ["odd paise", { base_paise: 99999, discount_paise: 1, total_paise: 99998 }],
    ["zero base", { base_paise: 0, discount_paise: 0, total_paise: 0 }],
  ])("quote: passes the server's numbers through untouched for %s", async (_n, row) => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { quote_checkout: { data: [row] } } }))
    expect(await quoteCheckout(ok)).toEqual({ quote: { basePaise: row.base_paise, discountPaise: row.discount_paise, totalPaise: row.total_paise } })
  })
  it.each([
    ["empty result", { data: [] }],
    ["null result", { data: null }],
    ["coupon_invalid", { error: { message: "coupon_invalid" } }],
    ["order_not_payable", { error: { message: "order_not_payable" } }],
  ])("quote: %s is an error, never a quote", async (_n, result) => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { quote_checkout: result } }))
    const r = await quoteCheckout(ok)
    expect(r.quote).toBeUndefined()
    expect(r.error).toBeTruthy()
  })
  it("defaults the method to upi and ignores a client-supplied amount", async () => {
    const sb = fakeSupabase({ rpc: { create_payment: { data: { id: "pay-1", amount_paise: 100 } } } })
    mockServer.mockResolvedValue(sb)
    mockAdmin.mockReturnValue(fakeSupabase())
    mockProvider.mockReturnValue({ name: "t", capture: jest.fn(async () => ({ providerPaymentId: "x" })) })
    await payNow({ ...ok, amount_paise: 1, amountPaise: 1, total_paise: 1 })
    expect(sb.rpc).toHaveBeenCalledWith("create_payment", { p_purpose: "report_order", p_ref: UUID, p_coupon: undefined, p_method: "upi" })
  })
})

describe("payNow failure modes", () => {
  const ok = { purpose: "consultation", ref: UUID, method: "card" }
  const setup = (provider: unknown, adminOpts = {}) => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_payment: { data: { id: "pay-1", amount_paise: 49900 } } } }))
    const admin = fakeSupabase(adminOpts)
    mockAdmin.mockReturnValue(admin)
    mockProvider.mockReturnValue(provider)
    return admin
  }
  it.each(Object.entries(CODE_COPY).filter(([c]) => ["order_not_payable", "booking_not_payable", "coupon_invalid", "order_incomplete"].includes(c)))(
    "create_payment %s is reported and nothing is captured",
    async (code, copy) => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_payment: { error: { message: code } } } }))
      const capture = jest.fn()
      mockProvider.mockReturnValue({ capture })
      const r = await payNow(ok)
      expect(r.error).toMatch(copy)
      expect(capture).not.toHaveBeenCalled()
      expect(mockAdmin).not.toHaveBeenCalled()
    },
  )
  it("create_payment returning no row is an error", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_payment: { data: null } } }))
    expect((await payNow(ok)).error).toBeTruthy()
  })
  it("captures exactly the server-priced amount, even when it is zero (free coupon)", async () => {
    const capture = jest.fn(async () => ({ providerPaymentId: "stub_pay-1", raw: { stub: true } }))
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_payment: { data: { id: "pay-1", amount_paise: 0 } } } }))
    const admin = mockAdmin.mockReturnValue(fakeSupabase()) && mockAdmin()
    mockProvider.mockReturnValue({ capture })
    expect(await payNow({ ...ok, method: "netbanking" })).toEqual({ ok: true, paymentId: "pay-1" })
    expect(capture).toHaveBeenCalledWith({ id: "pay-1", amountPaise: 0, method: "netbanking" })
    expect(admin.rpc).toHaveBeenCalledWith("mark_payment_paid", { p_payment: "pay-1", p_provider_payment_id: "stub_pay-1", p_method: "netbanking", p_raw: { stub: true } })
  })
  it("a declined capture marks the payment failed, tells the user they were not charged and does not revalidate", async () => {
    const admin = setup({ capture: jest.fn(async () => { throw new Error("card_declined_by_bank_4242") }) })
    const r = await payNow(ok)
    expect(r).toEqual({ error: "Payment failed. You have not been charged." })
    expect(admin.rpc).toHaveBeenCalledWith("mark_payment_failed", { p_payment: "pay-1", p_reason: "card_declined_by_bank_4242" })
    expect(admin.rpc).not.toHaveBeenCalledWith("mark_payment_paid", expect.anything())
    expect(revalidatePath).not.toHaveBeenCalled()
  })
  it("a provider that throws a non-Error still fails safe", async () => {
    const admin = setup({ capture: jest.fn(async () => { throw "boom" }) }) // eslint-disable-line no-throw-literal
    expect((await payNow(ok)).error).toBe("Payment failed. You have not been charged.")
    expect(admin.rpc).toHaveBeenCalledWith("mark_payment_failed", { p_payment: "pay-1", p_reason: "capture_failed" })
  })
  it("an unconfigured gateway shows the configured copy", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_payment: { data: { id: "pay-1", amount_paise: 1 } } } }))
    mockAdmin.mockReturnValue(fakeSupabase())
    mockProvider.mockImplementation(() => { throw new Error("payments_not_configured") })
    expect((await payNow(ok)).error).toMatch(/aren't available/)
  })
  it("gateway errors never leak provider internals to the customer", async () => {
    setup({ capture: jest.fn(async () => { throw new Error("rzp_live_SECRET key invalid at https://api.razorpay.com/v1/orders") }) })
    const r = await payNow(ok)
    expect(JSON.stringify(r)).not.toMatch(/rzp_|razorpay|SECRET/i)
  })
  it("a failed mark_payment_paid (money taken, order not flipped) is treated as failed, not success", async () => {
    const admin = setup(
      { capture: jest.fn(async () => ({ providerPaymentId: "p" })) },
      { rpc: { mark_payment_paid: { error: { message: "payment_already_paid" } } } },
    )
    const r = await payNow(ok)
    expect(r.ok).toBeUndefined()
    expect(r.error).toBeTruthy()
    expect(admin.rpc).toHaveBeenCalledWith("mark_payment_failed", expect.objectContaining({ p_payment: "pay-1" }))
  })
  it("two concurrent clicks: the loser is stopped by the database and never reaches the gateway", async () => {
    const capture = jest.fn(async () => ({ providerPaymentId: "p" }))
    const sb = fakeSupabase()
    sb.rpc.mockReturnValueOnce(query({ data: { id: "pay-1", amount_paise: 100 } })).mockReturnValueOnce(query({ error: { message: "order_not_payable" } }))
    mockServer.mockResolvedValue(sb)
    mockAdmin.mockReturnValue(fakeSupabase())
    mockProvider.mockReturnValue({ capture })
    const [a, b] = await Promise.all([payNow({ purpose: "report_order", ref: UUID }), payNow({ purpose: "report_order", ref: UUID })])
    expect(a.ok).toBe(true)
    expect(b.error).toMatch(/can no longer be paid/)
    expect(capture).toHaveBeenCalledTimes(1)
  })
  // BUG: app/payments/actions.ts:49 calls createAdminClient() OUTSIDE the try block, after create_payment already inserted a
  // pending payment row. A missing SUPABASE_SECRET_KEY therefore throws out of the action (500 / unhandled) and leaves the
  // payment pending. Suggested fix: move `createAdminClient()` and `getPaymentProvider()` inside the try so the catch
  // path (mark_payment_failed + friendly error) runs, or build the admin client before create_payment.
  it.failing("a missing service-role key returns a friendly error instead of throwing", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_payment: { data: { id: "pay-1", amount_paise: 1 } } } }))
    mockAdmin.mockImplementation(() => { throw new Error("Missing environment variable SUPABASE_SECRET_KEY") })
    await expect(payNow(ok)).resolves.toEqual(expect.objectContaining({ error: expect.any(String) }))
  })
})

describe("askQuestion edges", () => {
  const sb = (opts = {}) => mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: { id: "r1" } }, questions: { data: { id: "q1" } } }, ...opts }))
  it.each([
    ["empty body", { orderId: UUID, body: "" }, "Please type your question."],
    ["whitespace body", { orderId: UUID, body: " \n\t " }, "Please type your question."],
    ["501 characters", { orderId: UUID, body: "x".repeat(501) }, undefined],
    ["non-uuid order", { orderId: "1", body: "hi" }, undefined],
    ["body not a string", { orderId: UUID, body: 5 }, undefined],
    ["null", null, undefined],
    ["attachment path over 300 characters", { orderId: UUID, body: "hi", attachmentPath: "a".repeat(301) }, undefined],
    ["attachment path not a string", { orderId: UUID, body: "hi", attachmentPath: 7 }, undefined],
  ])("refuses %s", async (_n, raw, message) => {
    const r = await askQuestion(raw)
    expect(r.questionId).toBeUndefined()
    expect(r.error).toBeTruthy()
    if (message) expect(r.error).toBe(message)
    expect(mockServer).not.toHaveBeenCalled()
  })
  it.each([
    ["exactly 500 characters", "x".repeat(500)],
    ["a single character", "?"],
    ["HTML (stored as text, escaped at render)", "<script>alert(1)</script>"],
    ["SQL-looking text", "'); DROP TABLE questions;--"],
    ["Devanagari", "मेरे घर का मुख्य द्वार कहाँ होना चाहिए?"],
  ])("accepts %s and stores the trimmed body", async (_n, body) => {
    const client = fakeSupabase({ tables: { reports: { data: { id: "r1" } }, questions: { data: { id: "q1" } } } })
    mockServer.mockResolvedValue(client)
    expect(await askQuestion({ orderId: UUID, body: `  ${body}\n` })).toEqual({ questionId: "q1" })
    const insert = client.from.mock.results[1]!.value.calls.find(([n]: [string]) => n === "insert")
    expect(insert[1][0]).toEqual({ report_id: "r1", body, attachment_path: null })
  })
  it("a report that is missing (or not the caller's, hidden by RLS) never reaches the insert", async () => {
    const client = fakeSupabase({ tables: { reports: { data: null } } })
    mockServer.mockResolvedValue(client)
    expect(await askQuestion({ orderId: UUID, body: "hi" })).toEqual({ error: "Report not found." })
    expect(client.from).toHaveBeenCalledTimes(1)
  })
  it("the free-question quota is reported as limitReached with friendly copy", async () => {
    sb({ tables: { reports: { data: { id: "r1" } }, questions: { error: { message: "free_question_limit_reached" } } } })
    const r = await askQuestion({ orderId: UUID, body: "again?" })
    expect(r.limitReached).toBe(true)
    expect(r.error).toMatch(/free follow-up/)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
  it("any other insert failure is generic and does not set limitReached", async () => {
    sb({ tables: { reports: { data: { id: "r1" } }, questions: { error: { message: "permission denied for table questions" } } } })
    const r = await askQuestion({ orderId: UUID, body: "hi" })
    expect(r).toEqual({ error: "Couldn't send your question. Please try again." })
  })
  it("revalidates the question thread of this order only", async () => {
    sb()
    await askQuestion({ orderId: UUID, body: "hi" })
    expect(revalidatePath).toHaveBeenCalledWith(`/reports/${UUID}/questions`)
  })
  it("accepts the path the upload form really produces (<user id>/<uuid>.<ext>)", async () => {
    sb()
    expect((await askQuestion({ orderId: UUID, body: "hi", attachmentPath: `user-1/${UUID}.png` })).questionId).toBe("q1")
  })
  // BUG: app/reports/actions.ts:10 accepts any string up to 300 chars as attachmentPath and stores it verbatim. The bucket's read
  // policy (migration 20261103000006) also allows reading any object referenced by a question row the caller can see, so
  // attaching another user's object path to your own question grants read access to their file (needs a guessable path).
  // Suggested fix: require `attachmentPath.startsWith(`${userId}/`)` and no ".." segment (requireSession() returns userId).
  it.failing.each([["../../someone-else/secret.pdf"], ["/etc/passwd"], ["other-user-id/file.png"]])("refuses an attachment path outside the caller's folder %j", async (attachmentPath) => {
    sb()
    const r = await askQuestion({ orderId: UUID, body: "hi", attachmentPath })
    expect(r.questionId).toBeUndefined()
  })
})

describe("saveLocation edges", () => {
  const link = "https://maps.app.goo.gl/abc"
  const reply = (body: unknown, status = 200) => jest.spyOn(global, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }))
  it.each([
    ["order not a uuid", ["12", link]],
    ["empty link", [UUID, ""]],
    ["whitespace link", [UUID, "   "]],
    ["link over 2048 chars", [UUID, "https://maps.app.goo.gl/" + "a".repeat(2048)]],
    ["http link", [UUID, "http://maps.app.goo.gl/abc"]],
    ["javascript link", [UUID, "javascript:alert(1)"]],
    ["lookalike host", [UUID, "https://maps.app.goo.gl.evil.com/abc"]],
    ["userinfo trick", [UUID, "https://google.com@evil.com/"]],
    ["internal metadata host (SSRF)", [UUID, "https://169.254.169.254/latest/meta-data"]],
    ["localhost (SSRF)", [UUID, "https://localhost:3000/"]],
    ["google lookalike TLD", [UUID, "https://google.evil/maps"]],
    ["non-strings", [null, undefined]],
  ])("refuses %s and never calls the coordinates service", async (_n, [id, url]) => {
    const fetched = reply({ success: true, latitude: 1, longitude: 2 })
    const r = await saveLocation(id, url)
    expect(r.error).toBeTruthy()
    expect(fetched).not.toHaveBeenCalled()
    expect(mockServer).not.toHaveBeenCalled()
  })
  it.each([
    ["maps.app.goo.gl", "https://maps.app.goo.gl/x"],
    ["goo.gl", "https://goo.gl/maps/x"],
    ["share.google", "https://share.google/S831BY6o54gFIF57v"],
    ["google.com", "https://google.com/maps?q=1,2"],
    ["www.google.com", "https://www.google.com/maps/@30.7,76.7,15z"],
    ["maps.google.com", "https://maps.google.com/?q=1,2"],
    ["google.co.in", "https://www.google.co.in/maps/place/x"],
    ["google.de", "https://www.google.de/maps"],
    ["google.com.au", "https://www.google.com.au/maps"],
  ])("accepts a %s link and passes it on", async (_n, url) => {
    const fetched = reply({ success: true, latitude: 30.7, longitude: 76.7 })
    const client = fakeSupabase()
    mockServer.mockResolvedValue(client)
    expect(await saveLocation(UUID, `  ${url}  `)).toEqual({})
    expect(JSON.parse(fetched.mock.calls[0]![1]!.body as string)).toEqual({ url })
    expect(client.rpc).toHaveBeenCalledWith("save_property_location", { p_order: UUID, p_latitude: 30.7, p_longitude: 76.7 })
  })
  it.each([
    ["latitude 90.0001", { success: true, latitude: 90.0001, longitude: 0 }],
    ["latitude -91", { success: true, latitude: -91, longitude: 0 }],
    ["longitude 180.5", { success: true, latitude: 0, longitude: 180.5 }],
    ["longitude -181", { success: true, latitude: 0, longitude: -181 }],
    ["coordinates as strings", { success: true, latitude: "30.7", longitude: "76.7" }],
    ["null coordinates", { success: true, latitude: null, longitude: null }],
    ["missing longitude", { success: true, latitude: 1 }],
    ["success false", { success: false, latitude: 1, longitude: 2 }],
    ["success as string", { success: "true", latitude: 1, longitude: 2 }],
    ["empty object", {}],
    ["NaN-like (serialised as null)", { success: true, latitude: NaN, longitude: NaN }],
    ["an array", [1, 2]],
  ])("rejects a service answer with %s without touching the database", async (_n, body) => {
    reply(body)
    const client = fakeSupabase()
    mockServer.mockResolvedValue(client)
    const r = await saveLocation(UUID, link)
    expect(r.error).toMatch(/Couldn't read a location/)
    expect(client.rpc).not.toHaveBeenCalled()
  })
  it.each([
    ["north pole", 90, 0],
    ["south pole", -90, 0],
    ["antimeridian east", 0, 180],
    ["antimeridian west", 0, -180],
    ["null island", 0, 0],
    ["Mohali", 30.7046, 76.7179],
  ])("accepts the boundary coordinate %s (%p, %p)", async (_n, latitude, longitude) => {
    reply({ success: true, latitude, longitude })
    mockServer.mockResolvedValue(fakeSupabase())
    expect(await saveLocation(UUID, link)).toEqual({})
  })
  it.each([[400], [404], [429], [500], [502], [503]])("a %s from the service becomes a friendly error", async (status) => {
    reply({ detail: "nope" }, status)
    const client = fakeSupabase()
    mockServer.mockResolvedValue(client)
    expect((await saveLocation(UUID, link)).error).toMatch(/Couldn't read a location/)
    expect(client.rpc).not.toHaveBeenCalled()
  })
  it("a timeout / network failure is a friendly error, not an exception", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(Object.assign(new Error("timeout"), { name: "TimeoutError" }))
    expect((await saveLocation(UUID, link)).error).toMatch(/Couldn't read a location/)
  })
  it("a service that returns non-JSON is a friendly error", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(new Response("<html>502 Bad Gateway</html>", { status: 200 }))
    expect((await saveLocation(UUID, link)).error).toMatch(/Couldn't read a location/)
  })
  it.each(["property_locked", "order_locked"])("%s from the database is reported", async (code) => {
    reply({ success: true, latitude: 1, longitude: 2 })
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { save_property_location: { error: { message: code } } } }))
    expect((await saveLocation(UUID, link)).error).toMatch(/can no longer be (edited|changed)/)
  })
  it("a signed-out caller never spends the (paid) coordinates service", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    const fetched = reply({ success: true, latitude: 1, longitude: 2 })
    await expect(saveLocation(UUID, link)).rejects.toThrow(/NEXT_REDIRECT/)
    expect(fetched).not.toHaveBeenCalled()
  })
})

describe("saveCustomerName / saveOrderDetails extra edges", () => {
  it.each([
    ["a single letter", "A"],
    ["exactly 120 characters", "n".repeat(120)],
    ["internal whitespace kept", "Asha   Rao"],
    ["HTML", "<b>Asha</b>"],
    ["emoji", "Asha 🙏"],
    ["Devanagari", "आशा राव"],
  ])("saves %s verbatim (trimmed only)", async (_n, name) => {
    const client = fakeSupabase()
    mockServer.mockResolvedValue(client)
    expect(await saveCustomerName(`\t${name} `)).toEqual({})
    const update = client.from.mock.results[0]!.value.calls.find(([n]: [string]) => n === "update")
    expect(update[1][0]).toEqual({ full_name: name })
  })
  it.each([[null], [undefined], [42], [{}], [["Asha"]]])("refuses a non-string name %j", async (raw) => {
    expect((await saveCustomerName(raw)).error).toBeTruthy()
    expect(mockServer).not.toHaveBeenCalled()
  })
  it("only updates the caller's own profile row", async () => {
    const client = fakeSupabase({ userId: "me" })
    mockServer.mockResolvedValue(client)
    await saveCustomerName("Asha")
    expect(client.from.mock.results[0]!.value.calls).toContainEqual(["eq", ["id", "me"]])
  })
  it.each([
    ["industrial is a valid type", { propertyType: "industrial", propertyName: "Mill", city: "Delhi" }, "Delhi"],
    ["commercial is not offered (yet)", { propertyType: "commercial", propertyName: "Shop", city: "Delhi" }, undefined],
    ["city casing matters", { propertyType: "residential", propertyName: "Home", city: "mohali" }, undefined],
    ["city with padding is not trimmed into a match", { propertyType: "residential", propertyName: "Home", city: " Mohali" }, undefined],
    ["prototype key as a city", { propertyType: "residential", propertyName: "Home", city: "constructor" }, undefined],
    ["name that is only a zero-width space is accepted by trim (documented)", { propertyType: "residential", propertyName: "​", city: "Mohali" }, "Mohali"],
    ["name exactly 120", { propertyType: "residential", propertyName: "p".repeat(120), city: "Mohali" }, "Mohali"],
    ["mapsUrl over 2048", { propertyType: "residential", propertyName: "Home", city: "Mohali", mapsUrl: "https://goo.gl/" + "a".repeat(2048) }, undefined],
  ])("%s", async (_n, input, city) => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { save_order_draft: { data: { id: "o1" } } } }))
    const r = await saveOrderDetails(input)
    if (city) expect(r).toEqual({ orderId: "o1" })
    else expect(r.error).toBeTruthy()
  })
  it("a double submit of the same draft returns the same order id (the SQL function is idempotent)", async () => {
    mockServer.mockImplementation(async () => fakeSupabase({ rpc: { save_order_draft: { data: { id: "o1" } } } }))
    const input = { propertyType: "residential", propertyName: "Villa", city: "Mohali" }
    const [a, b] = await Promise.all([saveOrderDetails(input), saveOrderDetails(input)])
    expect(a).toEqual(b)
  })
})

describe("deleteAccount edges", () => {
  const form = (confirm?: string) => {
    const f = new FormData()
    if (confirm !== undefined) f.set("confirm", confirm)
    return f
  }
  it.each([[undefined], [""], ["delete"], ["Delete"], [" DELETE"], ["DELETE "], ["DELETE\n"], ["DELET"], ["DELETEE"], ["yes"]])("requires the exact word, not %j", async (word) => {
    const r = await deleteAccount(undefined, form(word))
    expect(r.error).toBe("Type DELETE to confirm.")
    expect(mockAdmin).not.toHaveBeenCalled()
    expect(mockServer).not.toHaveBeenCalled()
  })
  it("a file field named confirm is not accepted as the word", async () => {
    const f = new FormData()
    f.set("confirm", new File(["DELETE"], "DELETE"))
    expect((await deleteAccount(undefined, f)).error).toBe("Type DELETE to confirm.")
  })
  it.each(["account_has_active_work", "not_authenticated"])("%s from the database is surfaced and the user is NOT signed out", async (code) => {
    const server = fakeSupabase()
    mockServer.mockResolvedValue(server)
    mockAdmin.mockReturnValue(fakeSupabase({ rpc: { anonymise_user: { error: { message: code } } } }))
    const r = await deleteAccount(undefined, form("DELETE"))
    expect(r.error).toBeTruthy()
    expect(server.auth.signOut).not.toHaveBeenCalled()
  })
  it("still deletes the account when removing files fails, then signs out and redirects home", async () => {
    const server = fakeSupabase()
    mockServer.mockResolvedValue(server)
    const admin = fakeSupabase({ rpc: { anonymise_user: { data: ["u/a.pdf", "u/b.pdf"] } } })
    admin.storage.from.mockReturnValue({ remove: jest.fn(async () => ({ error: { message: "storage down" } })) } as never)
    mockAdmin.mockReturnValue(admin)
    await expect(deleteAccount(undefined, form("DELETE"))).rejects.toThrow("NEXT_REDIRECT:/")
    expect(server.auth.signOut).toHaveBeenCalled()
  })
  it("does not touch storage when there are no files, and passes only the caller's id", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: "me" }))
    const admin = fakeSupabase({ rpc: { anonymise_user: { data: [] } } })
    mockAdmin.mockReturnValue(admin)
    await expect(deleteAccount(undefined, form("DELETE"))).rejects.toThrow("NEXT_REDIRECT:/")
    expect(admin.rpc).toHaveBeenCalledWith("anonymise_user", { p_user: "me" })
    expect(admin.storage.from).not.toHaveBeenCalled()
  })
  it("a signed-out caller can never reach the service-role client", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    await expect(deleteAccount(undefined, form("DELETE"))).rejects.toThrow(/NEXT_REDIRECT:\/sign-in/)
    expect(mockAdmin).not.toHaveBeenCalled()
  })
})
