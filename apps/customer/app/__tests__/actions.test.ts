/** @jest-environment node */
import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockAdmin = jest.fn()
const mockProvider = jest.fn()
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../../lib/supabase/admin", () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }))
jest.mock("../../lib/payments/provider", () => ({ getPaymentProvider: (...a: unknown[]) => mockProvider(...a) }))
jest.mock("next/headers", () => ({ headers: async () => new Headers({ referer: "https://tv.test/order/review?x=1" }) }))
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }))
jest.mock("next/navigation", () => ({
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))

import { revalidatePath } from "next/cache"
import { deleteAccount } from "../account/actions"
import { cancelBooking, holdSlot } from "../consultants/actions"
import { saveCustomerName, saveOrderDetails } from "../order/actions"
import { payNow, quoteCheckout } from "../payments/actions"
import { askQuestion } from "../reports/actions"

const UUID = "00000000-0000-4000-8000-000000000001"
beforeEach(() => {
  jest.clearAllMocks()
  for (const l of ["error", "warn", "info"] as const) jest.spyOn(console, l).mockImplementation(() => undefined)
})

describe("saveCustomerName", () => {
  it("refuses a blank or oversized name without touching the database", async () => {
    expect((await saveCustomerName("   ")).error).toBe("Enter your name")
    expect((await saveCustomerName("x".repeat(121))).error).toBe("Name is too long")
    expect(mockServer).not.toHaveBeenCalled()
  })
  it("needs a session", async () => {
    mockServer.mockReturnValue(fakeSupabase({ userId: null }))
    await expect(saveCustomerName("Asha")).rejects.toThrow("NEXT_REDIRECT:/sign-in?next=%2Forder%2Freview%3Fx%3D1")
  })
  it("saves the trimmed name on the profile, and reports a failure", async () => {
    mockServer.mockReturnValue(fakeSupabase())
    expect(await saveCustomerName(" Asha ")).toEqual({})
    mockServer.mockReturnValue(fakeSupabase({ tables: { profiles: { error: { message: "boom" } } } }))
    expect((await saveCustomerName("Asha")).error).toBeTruthy()
  })
})

describe("saveOrderDetails", () => {
  it.each([
    [{ propertyType: "residential", propertyName: "   ", city: "Mohali" }, "Enter a property name"],
    [{ propertyType: "residential", propertyName: "x".repeat(121), city: "Mohali" }, "Property name is too long"],
    [{ propertyType: "castle", propertyName: "Home", city: "Mohali" }, undefined],
    [{ propertyType: "residential", propertyName: "Home", city: "Atlantis" }, undefined],
    ["nonsense", undefined],
  ])("rejects invalid input %#", async (input, message) => {
    const r = await saveOrderDetails(input)
    expect(r.orderId).toBeUndefined()
    expect(r.error).toBeTruthy()
    if (message) expect(r.error).toBe(message)
  })

  it("saves through the SQL function with the state of the chosen city", async () => {
    const sb = fakeSupabase({ rpc: { save_order_draft: { data: { id: "ord-1" } } } })
    mockServer.mockResolvedValue(sb)
    expect(await saveOrderDetails({ propertyType: "residential", propertyName: " Villa ", city: "Mohali" })).toEqual({ orderId: "ord-1" })
    expect(sb.rpc).toHaveBeenCalledWith("save_order_draft", { p_property_type: "residential", p_name: "Villa", p_city: "Mohali", p_state: "Punjab" })
  })

  it("turns a database failure into customer copy", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { save_order_draft: { error: { message: "property_locked" } } } }))
    expect((await saveOrderDetails({ propertyType: "residential", propertyName: "Villa", city: "Mohali" })).error).toMatch(/can no longer be edited/)
  })
})

describe("saveOrderDetails with a Google Maps link", () => {
  const input = { propertyType: "residential", propertyName: "Villa", city: "Mohali", mapsUrl: "https://maps.app.goo.gl/abc?g_st=ic" }
  const db = () => {
    const sb = fakeSupabase({ rpc: { save_order_draft: { data: { id: "ord-1", property_id: "prop-1" } } } })
    mockServer.mockResolvedValue(sb)
    return sb
  }
  const api = (body: unknown, status = 200) => jest.spyOn(global, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }))
  afterEach(() => jest.restoreAllMocks())

  it("stores the coordinates the service returns on the property", async () => {
    const sb = db()
    const fetched = api({ success: true, latitude: 30.647995, longitude: 76.738643 })
    expect(await saveOrderDetails(input)).toEqual({ orderId: "ord-1" })
    expect(JSON.parse(fetched.mock.calls[0]![1]!.body as string)).toEqual({ url: input.mapsUrl })
    expect(sb.from).toHaveBeenCalledWith("properties")
    const { calls } = sb.from.mock.results[0]!.value
    expect(calls).toContainEqual(["update", [{ latitude: 30.647995, longitude: 76.738643 }]])
    expect(calls).toContainEqual(["eq", ["id", "prop-1"]])
  })
  it("does not call the service without a link", async () => {
    const sb = db()
    const fetched = api({})
    expect(await saveOrderDetails({ ...input, mapsUrl: "  " })).toEqual({ orderId: "ord-1" })
    expect(fetched).not.toHaveBeenCalled()
    expect(sb.from).not.toHaveBeenCalled()
  })
  it.each(["not a url", "http://maps.app.goo.gl/abc", "https://evil.example/maps", "https://google.com.evil.example/maps"])(
    "refuses %s without calling the service",
    async (mapsUrl) => {
      const fetched = api({})
      expect((await saveOrderDetails({ ...input, mapsUrl })).error).toMatch(/Google Maps/)
      expect(fetched).not.toHaveBeenCalled()
    },
  )
  it.each([
    [{ success: false }, 200],
    [{ success: true, latitude: 200, longitude: 0 }, 200],
    [{ detail: "boom" }, 500],
  ])("saves nothing when the service gives no usable location %#", async (body, status) => {
    const sb = db()
    api(body, status)
    expect((await saveOrderDetails(input)).error).toMatch(/location/)
    expect(sb.rpc).not.toHaveBeenCalled()
  })
  it.each(["https://www.google.com/maps/place/x", "https://maps.google.co.in/?q=1,2", "https://goo.gl/maps/abc", "https://share.google/S831BY6o54gFIF57v"])("accepts %s", async (mapsUrl) => {
    db()
    api({ success: true, latitude: 1, longitude: 2 })
    expect(await saveOrderDetails({ ...input, mapsUrl })).toEqual({ orderId: "ord-1" })
  })
  it("reports a failure to store the coordinates", async () => {
    mockServer.mockResolvedValue(
      fakeSupabase({ rpc: { save_order_draft: { data: { id: "ord-1", property_id: "prop-1" } } }, tables: { properties: { error: { message: "boom" } } } }),
    )
    api({ success: true, latitude: 1, longitude: 2 })
    const r = await saveOrderDetails(input)
    expect(r.orderId).toBeUndefined()
    expect(r.error).toBeTruthy()
  })
  it("needs a session before spending the service", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    const fetched = api({})
    await expect(saveOrderDetails(input)).rejects.toThrow("NEXT_REDIRECT:/sign-in?next=%2Forder%2Freview%3Fx%3D1")
    expect(fetched).not.toHaveBeenCalled()
  })
})

describe("payments", () => {
  it("quoteCheckout rejects malformed requests before touching the database", async () => {
    expect(await quoteCheckout({ purpose: "report_order", ref: "nope" })).toEqual({ error: "Invalid request." })
    expect(mockServer).not.toHaveBeenCalled()
  })
  it("quoteCheckout returns the server-computed amounts", async () => {
    const sb = fakeSupabase({ rpc: { quote_checkout: { data: [{ base_paise: 100, discount_paise: 10, total_paise: 90 }] } } })
    mockServer.mockResolvedValue(sb)
    expect(await quoteCheckout({ purpose: "report_order", ref: UUID, coupon: " WELCOME10 " })).toEqual({ quote: { basePaise: 100, discountPaise: 10, totalPaise: 90 } })
    expect(sb.rpc).toHaveBeenCalledWith("quote_checkout", { p_purpose: "report_order", p_ref: UUID, p_coupon: "WELCOME10" })
  })
  it("quoteCheckout explains a bad coupon and an empty quote", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { quote_checkout: { error: { message: "coupon_invalid" } } } }))
    expect((await quoteCheckout({ purpose: "report_order", ref: UUID, coupon: "NOPE" })).error).toBe("That coupon code isn't valid for this purchase.")
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { quote_checkout: { data: [] } } }))
    expect((await quoteCheckout({ purpose: "report_order", ref: UUID })).error).toBeTruthy()
  })

  const paid = () => {
    const server = fakeSupabase({ rpc: { create_payment: { data: { id: "pay-1", amount_paise: 500 } } } })
    const admin = fakeSupabase()
    mockServer.mockResolvedValue(server)
    mockAdmin.mockReturnValue(admin)
    return { server, admin }
  }
  it("payNow rejects an invalid method or purpose", async () => {
    expect(await payNow({ purpose: "report_order", ref: UUID, method: "cash" })).toEqual({ error: "Invalid request." })
    expect(await payNow({ purpose: "gift", ref: UUID })).toEqual({ error: "Invalid request." })
  })
  it("payNow prices, captures and marks the payment paid, then refreshes reports", async () => {
    const { admin } = paid()
    mockProvider.mockReturnValue({ capture: jest.fn(async () => ({ providerPaymentId: "prov-1", raw: { ok: 1 } })) })
    expect(await payNow({ purpose: "report_order", ref: UUID })).toEqual({ ok: true, paymentId: "pay-1" })
    expect(admin.rpc).toHaveBeenCalledWith("mark_payment_paid", { p_payment: "pay-1", p_provider_payment_id: "prov-1", p_method: "upi", p_raw: { ok: 1 } })
    expect(revalidatePath).toHaveBeenCalledWith("/reports")
  })
  it("payNow reports a pricing failure and never contacts the gateway", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_payment: { error: { message: "order_incomplete" } } } }))
    expect((await payNow({ purpose: "report_order", ref: UUID })).error).toMatch(/upload your floor plan/)
    expect(mockProvider).not.toHaveBeenCalled()
  })
  it("payNow marks the payment failed when the gateway throws, and says nobody was charged", async () => {
    const { admin } = paid()
    mockProvider.mockReturnValue({ capture: jest.fn(async () => { throw new Error("gateway down") }) })
    expect(await payNow({ purpose: "report_order", ref: UUID })).toEqual({ error: "Payment failed. You have not been charged." })
    expect(admin.rpc).toHaveBeenCalledWith("mark_payment_failed", { p_payment: "pay-1", p_reason: "gateway down" })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
  it("payNow marks the payment failed when it cannot be recorded as paid", async () => {
    const { admin } = paid()
    mockProvider.mockReturnValue({ capture: jest.fn(async () => ({ providerPaymentId: "p" })) })
    admin.rpc.mockImplementation(((name: string) => fakeSupabase({ rpc: { mark_payment_paid: { error: new Error("payments_not_configured") } } }).rpc(name)) as never)
    expect((await payNow({ purpose: "report_order", ref: UUID })).error).toMatch(/aren't available yet/)
  })
  it("payNow with a non-Error throw still fails safely", async () => {
    paid()
    mockProvider.mockReturnValue({ capture: jest.fn(async () => { throw "weird" }) })
    expect((await payNow({ purpose: "report_order", ref: UUID })).error).toBe("Payment failed. You have not been charged.")
  })
})

describe("consultant bookings", () => {
  it("holdSlot validates the slot and the timestamp", async () => {
    expect(await holdSlot({ consultantId: "x", startsAt: "2026-01-01T00:00:00Z" })).toEqual({ error: "Invalid slot." })
    expect(await holdSlot({ consultantId: UUID, startsAt: "tomorrow" })).toEqual({ error: "Invalid slot." })
  })
  it("holdSlot attaches the latest delivered report and returns the booking", async () => {
    const sb = fakeSupabase({ tables: { orders: { data: { id: "ord-9" } } }, rpc: { create_booking: { data: { id: "bk-1" } } } })
    mockServer.mockResolvedValue(sb)
    expect(await holdSlot({ consultantId: UUID, startsAt: "2026-05-01T10:00:00+05:30" })).toEqual({ bookingId: "bk-1" })
    expect(sb.rpc).toHaveBeenCalledWith("create_booking", { p_consultant: UUID, p_starts_at: "2026-05-01T10:00:00+05:30", p_order: "ord-9" })
  })
  it("holdSlot works without any delivered report, and explains a taken slot", async () => {
    const sb = fakeSupabase({ tables: { orders: { data: null } }, rpc: { create_booking: { data: { id: "bk-2" } } } })
    mockServer.mockResolvedValue(sb)
    await holdSlot({ consultantId: UUID, startsAt: "2026-05-01T10:00:00Z" })
    expect(sb.rpc).toHaveBeenCalledWith("create_booking", expect.objectContaining({ p_order: undefined }))
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { create_booking: { error: { message: "slot_taken" } } } }))
    expect((await holdSlot({ consultantId: UUID, startsAt: "2026-05-01T10:00:00Z" })).error).toMatch(/just booked/)
  })
  it("cancelBooking validates, cancels and refreshes the list", async () => {
    expect(await cancelBooking("nope")).toEqual({ error: "Invalid booking." })
    mockServer.mockResolvedValue(fakeSupabase())
    expect(await cancelBooking(UUID)).toEqual({ ok: true })
    expect(revalidatePath).toHaveBeenCalledWith("/reports")
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { cancel_booking: { error: { message: "too_late_to_cancel" } } } }))
    expect((await cancelBooking(UUID)).error).toMatch(/starts too soon/)
  })
})

describe("askQuestion", () => {
  it.each([
    [{ orderId: UUID, body: "   " }, "Please type your question."],
    [{ orderId: UUID, body: "x".repeat(501) }, undefined],
    [{ orderId: "bad", body: "hi" }, undefined],
  ])("rejects invalid input %#", async (input, msg) => {
    const r = await askQuestion(input)
    expect(r.error).toBeTruthy()
    if (msg) expect(r.error).toBe(msg)
  })
  it("needs an existing report", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: null } } }))
    expect(await askQuestion({ orderId: UUID, body: "hi" })).toEqual({ error: "Report not found." })
  })
  it("stores the question and refreshes the thread page", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: { id: "r1" } }, questions: { data: { id: "q1" } } } }))
    expect(await askQuestion({ orderId: UUID, body: "hello", attachmentPath: "a/b.png" })).toEqual({ questionId: "q1" })
    expect(revalidatePath).toHaveBeenCalledWith(`/reports/${UUID}/questions`)
  })
  it("flags the free-question limit and hides other insert errors", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: { id: "r1" } }, questions: { error: { message: "free_question_limit_reached" } } } }))
    expect(await askQuestion({ orderId: UUID, body: "again" })).toMatchObject({ limitReached: true })
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: { id: "r1" } }, questions: { error: { message: "weird" } } } }))
    expect(await askQuestion({ orderId: UUID, body: "again" })).toEqual({ error: "Couldn't send your question. Please try again." })
  })
})

describe("deleteAccount", () => {
  const form = (confirm: string) => {
    const f = new FormData()
    f.set("confirm", confirm)
    return f
  }
  it("requires the word DELETE", async () => {
    expect(await deleteAccount(undefined, form("delete"))).toEqual({ error: "Type DELETE to confirm." })
  })
  it("requires a session", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ userId: null }))
    await expect(deleteAccount(undefined, form("DELETE"))).rejects.toThrow("NEXT_REDIRECT:/sign-in?next=%2Forder%2Freview%3Fx%3D1")
  })
  it("surfaces an in-flight order as the reason it was refused", async () => {
    mockServer.mockResolvedValue(fakeSupabase())
    mockAdmin.mockReturnValue(fakeSupabase({ rpc: { anonymise_user: { error: { message: "account_has_active_work" } } } }))
    expect((await deleteAccount(undefined, form("DELETE"))).error).toMatch(/report in progress/)
  })
  it("anonymises, removes uploaded files, signs out and goes home", async () => {
    const server = fakeSupabase()
    const admin = fakeSupabase({ rpc: { anonymise_user: { data: ["u/o/plan.pdf"] } } })
    mockServer.mockResolvedValue(server)
    mockAdmin.mockReturnValue(admin)
    await expect(deleteAccount(undefined, form("DELETE"))).rejects.toThrow("NEXT_REDIRECT:/")
    expect(admin.rpc).toHaveBeenCalledWith("anonymise_user", { p_user: "user-1" })
    expect(server.auth.signOut).toHaveBeenCalled()
  })
  it("still finishes when some files cannot be removed, and when there are none", async () => {
    const admin = fakeSupabase({ rpc: { anonymise_user: { data: ["a"] } } })
    admin.storage.from.mockReturnValue({ remove: jest.fn(async () => ({ error: { message: "x" } })) } as never)
    mockServer.mockResolvedValue(fakeSupabase())
    mockAdmin.mockReturnValue(admin)
    await expect(deleteAccount(undefined, form("DELETE"))).rejects.toThrow("NEXT_REDIRECT:/")
    mockAdmin.mockReturnValue(fakeSupabase({ rpc: { anonymise_user: { data: [] } } }))
    await expect(deleteAccount(undefined, form("DELETE"))).rejects.toThrow("NEXT_REDIRECT:/")
  })
})
