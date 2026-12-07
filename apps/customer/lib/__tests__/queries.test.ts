import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
jest.mock("../supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("react", () => ({ ...jest.requireActual("react"), cache: (fn: unknown) => fn }))

import { getBooking } from "../queries/bookings"
import { getConsultant, listConsultants } from "../queries/consultants"
import { getFreeQuestionLimit, getQuestionThreads } from "../queries/questions"
import { getReportCard, listReports, toReport } from "../queries/reports"

const use = (opts: Parameters<typeof fakeSupabase>[0]) => mockServer.mockResolvedValue(fakeSupabase(opts))
beforeEach(() => jest.clearAllMocks())

const order = (over: object = {}) => ({
  id: "o1", order_number: "VST-1", status: "paid", expected_delivery_at: null, delivered_at: null,
  properties: { property_type: "residential", name: "Villa", city: "Mohali", state: null }, ...over,
})

describe("reports", () => {
  it("a paid order is in progress and 'Processing' until a date is promised", () => {
    expect(toReport(order())).toMatchObject({ status: "in-progress", note: "Processing", title: "Villa", location: "Mohali, Punjab", image: "/photos/apartment.jpg" })
    expect(toReport(order({ expected_delivery_at: "2026-03-05T10:00:00Z" })).note).toBe("Expected by 5 Mar 2026")
  })
  it("a delivered order is completed with its delivery date", () => {
    expect(toReport(order({ status: "delivered", delivered_at: "2026-03-05T10:00:00Z" }))).toMatchObject({ status: "completed", note: "Delivered 5 Mar 2026" })
  })
  it("a delivered order with no recorded date never shows 1 Jan 1970", () => {
    expect(toReport(order({ status: "delivered", delivered_at: null })).note).toBe("Delivered")
  })
  it("tolerates a missing property and an unknown city", () => {
    expect(toReport(order({ properties: null }))).toMatchObject({ title: "Property", location: "" })
    expect(toReport(order({ properties: { property_type: "industrial", name: "Mill", city: "Pune", state: null } })).location).toBe("Pune")
  })
  it("listReports maps rows; an error is thrown, no rows is an empty list", async () => {
    use({ tables: { orders: { data: [order(), order({ id: "o2" })] } } })
    expect((await listReports()).map((r) => r.id)).toEqual(["o1", "o2"])
    use({ tables: { orders: { data: null } } })
    expect(await listReports()).toEqual([])
    use({ tables: { orders: { error: new Error("db") } } })
    await expect(listReports()).rejects.toThrow("db")
  })
  it("getReportCard returns null for an order that is not yours", async () => {
    use({ tables: { orders: { data: null } } })
    expect(await getReportCard("x")).toBeNull()
    use({ tables: { orders: { data: order() } } })
    expect((await getReportCard("o1"))?.orderNumber).toBe("VST-1")
    use({ tables: { orders: { error: new Error("db") } } })
    await expect(getReportCard("o1")).rejects.toThrow("db")
  })
})

describe("consultants", () => {
  const row = {
    id: "u1", slug: "meera", name: "Dr. Meera", rating: "4.8", review_count: 12, highlights: ["h"], categories: ["residential", "commercial"],
    tags: ["t"], expertise: ["e"], about: "a", years_experience: 15, consultations_count: 1500, fee_paise: 150000, duration_mins: 45,
    timezone: "Asia/Kolkata", photo_url: null, list_photo_url: "/l.png",
  }
  it("maps database rows to the view model", async () => {
    use({ tables: { consultants: { data: [row] } } })
    expect((await listConsultants())[0]).toMatchObject({ id: "meera", uuid: "u1", rating: 4.8, categories: ["Residential", "Commercial"], yearsExperience: "15+", consultations: "1.5K+", fee: 1500, photo: undefined, listPhoto: "/l.png" })
  })
  it("getConsultant is null when the slug is unknown; errors are thrown", async () => {
    use({ tables: { consultants: { data: null } } })
    expect(await getConsultant("nope")).toBeNull()
    use({ tables: { consultants: { data: row } } })
    expect((await getConsultant("meera"))?.name).toBe("Dr. Meera")
    use({ tables: { consultants: { error: new Error("x") } } })
    await expect(getConsultant("meera")).rejects.toThrow("x")
    await expect(listConsultants()).rejects.toThrow("x")
    use({ tables: { consultants: { data: null } } })
    expect(await listConsultants()).toEqual([])
  })
})

describe("getBooking", () => {
  const b = (orders: unknown) => ({ id: "b1", consultant_id: "c1", status: "confirmed", starts_at: "s", ends_at: "e", hold_expires_at: null, meet_url: null, fee_paise: 100, orders })
  it("is null when the booking is not visible to the customer", async () => {
    use({ tables: { bookings: { data: null } } })
    expect(await getBooking("b1")).toBeNull()
  })
  it("describes the property, deriving the state from the city when it is missing", async () => {
    use({ tables: { bookings: { data: b({ properties: { name: "Villa", city: "Mohali", state: null, property_type: "residential" } }) } } })
    expect((await getBooking("b1"))?.property).toEqual({ title: "Villa", location: "Mohali, Punjab", type: "residential", image: "/photos/apartment.jpg" })
    use({ tables: { bookings: { data: b({ properties: { name: "Mill", city: "Pune", state: null, property_type: "industrial" } }) } } })
    expect((await getBooking("b1"))?.property?.location).toBe("Pune")
  })
  it("has no property when no report is attached", async () => {
    use({ tables: { bookings: { data: b(null) } } })
    expect((await getBooking("b1"))?.property).toBeNull()
  })
})

describe("questions", () => {
  it("free allowance comes from the product, defaulting to one", async () => {
    use({ tables: { orders: { data: { products: { free_questions: 3 } } } } })
    expect(await getFreeQuestionLimit("o")).toBe(3)
    use({ tables: { orders: { data: null } } })
    expect(await getFreeQuestionLimit("o")).toBe(1)
  })
  it("no report yet means no threads", async () => {
    use({ tables: { reports: { data: null } } })
    expect(await getQuestionThreads("o")).toEqual({ threads: [], reportId: null })
  })
  it("returns threads with replies in order and signed attachment links", async () => {
    use({
      tables: {
        reports: { data: { id: "r1" } },
        questions: { data: [{
          id: "q1", body: "b", status: "answered", created_at: "1", attachment_path: "a.png",
          question_replies: [
            { id: "r2", body: "second", created_at: "3", attachment_path: null },
            { id: "r1", body: "first", created_at: "2", attachment_path: "b.png" },
          ],
        }] },
      },
    })
    const { threads, reportId } = await getQuestionThreads("o")
    expect(reportId).toBe("r1")
    expect(threads[0]!.attachment_url).toBe("https://signed.test/a.png")
    expect(threads[0]!.replies.map((r) => [r.id, r.attachment_url])).toEqual([["r1", "https://signed.test/b.png"], ["r2", null]])
  })
  it("a report with no questions is an empty thread list without signing anything", async () => {
    use({ tables: { reports: { data: { id: "r1" } }, questions: { data: null } } })
    expect((await getQuestionThreads("o")).threads).toEqual([])
  })
})
