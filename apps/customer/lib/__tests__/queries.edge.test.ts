import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
jest.mock("../supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("react", () => ({ ...jest.requireActual("react"), cache: (fn: unknown) => fn }))

import { getBooking } from "../queries/bookings"
import { getConsultant, listConsultants } from "../queries/consultants"
import { getFreeQuestionLimit, getQuestionThreads } from "../queries/questions"
import { getReportCard, listReports, toReport } from "../queries/reports"

const use = (opts: Parameters<typeof fakeSupabase>[0]) => {
  const sb = fakeSupabase(opts)
  mockServer.mockResolvedValue(sb)
  return sb
}
beforeEach(() => jest.clearAllMocks())

const order = (over: object = {}) => ({
  id: "o1", order_number: "VST-1", status: "paid", expected_delivery_at: null, delivered_at: null,
  compass_entrance_deg: null, compass_center_deg: null, compass_last_wall_deg: null,
  properties: { property_type: "residential" as const, name: "Villa", city: "Mohali", state: null, latitude: null }, ...over,
})
const prop = (over: object) => ({ property_type: "residential" as const, name: "Villa", city: "Mohali", state: null, latitude: null, ...over })

describe("toReport edges", () => {
  it.each([
    ["Mohali", null, "Mohali, Punjab"],
    ["Chandigarh", null, "Chandigarh, Chandigarh"],
    ["Mohali", "Haryana", "Mohali, Haryana"], // the stored state beats the lookup table
    ["Pune", null, "Pune"],
    ["Pune", "Maharashtra", "Pune, Maharashtra"],
    ["", null, ""],
    ["", "Punjab", ", Punjab"], // blank city with a state: documents the odd output rather than hiding it
  ])("location for city %j / state %j is %j", (city, state, location) => {
    expect(toReport(order({ properties: prop({ city, state }) })).location).toBe(location)
  })
  // BUG: lib/queries/reports.ts:34 and lib/queries/bookings.ts:34 look the state up with `CITY_STATE[p.city]`, a plain object, so a
  // city named like an Object.prototype member ("constructor", "toString", "__proto__") yields "constructor, function Object() {...}".
  // The city column is free text in the DB. Suggested fix: `Object.hasOwn(CITY_STATE, city) ? CITY_STATE[city] : undefined`
  // (or make CITY_STATE a Map / Object.create(null)); same for `CITY_STATE[city] ?? undefined` in app/order/actions.ts:77.
  it.failing.each([["constructor"], ["toString"], ["__proto__"], ["hasOwnProperty"]])("a city named %j does not pick up a prototype member as its state", (city) => {
    expect(toReport(order({ properties: prop({ city }) })).location).toBe(city)
  })
  it.each([
    ["residential", "/photos/apartment.jpg"],
    ["industrial", "/photos/office.png"],
    ["commercial", "/photos/office.png"],
  ])("a %s property uses %s", (property_type, image) => {
    expect(toReport(order({ properties: prop({ property_type }) })).image).toBe(image)
  })
  it("a property type the app does not know (new enum value in the DB) fails loudly rather than rendering a wrong photo", () => {
    expect(() => toReport(order({ properties: prop({ property_type: "farmhouse" }) }))).toThrow(TypeError)
  })
  it.each([
    ["paid", "in-progress"], ["data_verification", "in-progress"], ["report_preparation", "in-progress"], ["in_review", "in-progress"],
    ["delivered", "completed"], ["DELIVERED", "in-progress"], ["cancelled", "in-progress"], ["", "in-progress"],
  ])("status %j is %s", (status, expected) => {
    expect(toReport(order({ status })).status).toBe(expected)
  })
  it.each([
    ["delivery near midnight UTC is shown in IST", { status: "delivered", delivered_at: "2026-03-05T20:00:00Z" }, "Delivered 6 Mar 2026"],
    ["expected date wins when not delivered", { expected_delivery_at: "2026-12-31T18:30:00Z" }, "Expected by 1 Jan 2027"],
    ["a delivered order ignores its expected date", { status: "delivered", expected_delivery_at: "2026-01-01T00:00:00Z", delivered_at: null }, "Delivered"],
    ["an undelivered order with a stray delivered_at still shows the expectation", { delivered_at: "2026-01-01T00:00:00Z", expected_delivery_at: null }, "Processing"],
  ])("note: %s", (_n, over, note) => {
    expect(toReport(order(over)).note).toBe(note)
  })
  it("compass and location capabilities follow the order state", () => {
    expect(toReport(order())).toMatchObject({ canAddCompass: true, canAddLocation: true })
    expect(toReport(order({ status: "delivered" }))).toMatchObject({ canAddCompass: false, canAddLocation: false })
    expect(toReport(order({ compass_entrance_deg: 1, compass_center_deg: 2, compass_last_wall_deg: 3, properties: prop({ latitude: 0 }) }))).toMatchObject({
      canAddCompass: false,
      canAddLocation: false,
    })
  })
  it("a missing property row cannot add a location (nothing to attach it to)", () => {
    expect(toReport(order({ properties: null })).canAddLocation).toBe(false)
  })
})

describe("report queries edges", () => {
  it("listReports only asks for paid and delivered statuses, newest first", async () => {
    const sb = use({ tables: { orders: { data: [] } } })
    await listReports()
    const calls = sb.from.mock.results[0]!.value.calls
    expect(calls).toContainEqual(["in", ["status", ["paid", "data_verification", "report_preparation", "in_review", "delivered"]]])
    expect(calls).toContainEqual(["order", ["created_at", { ascending: false }]])
  })
  it("getReportCard: not found is null, an error is thrown", async () => {
    use({ tables: { orders: { data: null } } })
    expect(await getReportCard("x")).toBeNull()
    use({ tables: { orders: { error: new Error("rls") } } })
    await expect(getReportCard("x")).rejects.toThrow("rls")
  })
  it("getReportCard looks up exactly the requested order id", async () => {
    const sb = use({ tables: { orders: { data: order() } } })
    expect((await getReportCard("o1"))?.id).toBe("o1")
    expect(sb.from.mock.results[0]!.value.calls).toContainEqual(["eq", ["id", "o1"]])
  })
})

describe("getBooking edges", () => {
  const row = (over: object = {}) => ({
    id: "b1", consultant_id: "c1", status: "confirmed", starts_at: "2026-03-05T10:00:00Z", ends_at: "2026-03-05T10:45:00Z",
    hold_expires_at: null, meet_url: null, fee_paise: 49900,
    orders: { properties: { name: "Villa", city: "Mohali", state: null, property_type: "residential" } }, ...over,
  })
  it("not found is null", async () => {
    use({ tables: { bookings: { data: null } } })
    expect(await getBooking("b1")).toBeNull()
  })
  it.each([
    ["no order attached", { orders: null }],
    ["order without a property", { orders: { properties: null } }],
  ])("%s -> property is null, nothing else is lost", async (_n, over) => {
    use({ tables: { bookings: { data: row(over) } } })
    expect(await getBooking("b1")).toMatchObject({ id: "b1", property: null, fee_paise: 49900 })
  })
  it.each([
    ["Mohali", null, "Mohali, Punjab"],
    ["Mohali", "Haryana", "Mohali, Haryana"],
    ["Pune", null, "Pune"],
  ])("property location %s/%s -> %s", async (city, state, location) => {
    use({ tables: { bookings: { data: row({ orders: { properties: { name: "V", city, state, property_type: "industrial" } } }) } } })
    expect((await getBooking("b1"))?.property).toMatchObject({ location, image: "/photos/office.png", type: "industrial" })
  })
  it("passes hold expiry and meeting link through for a pending hold", async () => {
    use({ tables: { bookings: { data: row({ status: "pending_payment", hold_expires_at: "2026-03-05T09:10:00Z", meet_url: "https://meet.test/x" }) } } })
    expect(await getBooking("b1")).toMatchObject({ status: "pending_payment", hold_expires_at: "2026-03-05T09:10:00Z", meet_url: "https://meet.test/x" })
  })
})

describe("consultant queries edges", () => {
  const c = (over: object = {}) => ({
    id: "uuid-1", slug: "meera", name: "Meera", rating: "4.85", review_count: 12, highlights: ["a"], categories: ["residential", "industrial"],
    tags: [], expertise: [], about: "x", years_experience: 15, consultations_count: 1999, fee_paise: 299950, duration_mins: 45,
    timezone: "Asia/Kolkata", photo_url: null, list_photo_url: null, is_active: true, ...over,
  })
  it("maps units and formats: rating string -> number, paise -> rupees, counts compact, categories capitalised", async () => {
    use({ tables: { consultants: { data: [c()] } } })
    const [m] = await listConsultants()
    expect(m).toMatchObject({
      id: "meera", uuid: "uuid-1", rating: 4.85, reviews: 12, fee: 2999.5, yearsExperience: "15+", consultations: "1.9K+",
      categories: ["Residential", "Industrial"], photo: undefined, listPhoto: undefined, durationMins: 45,
    })
  })
  it.each([
    ["zero fee (free consultation)", { fee_paise: 0 }, { fee: 0 }],
    ["a fee that is not a whole rupee", { fee_paise: 1 }, { fee: 0.01 }],
    ["zero experience", { years_experience: 0 }, { yearsExperience: "0+" }],
    ["no consultations yet", { consultations_count: 0 }, { consultations: "0" }],
    ["unrated", { rating: "0", review_count: 0 }, { rating: 0, reviews: 0 }],
    ["photos present", { photo_url: "/p.jpg", list_photo_url: "/l.jpg" }, { photo: "/p.jpg", listPhoto: "/l.jpg" }],
    ["no categories", { categories: [] }, { categories: [] }],
  ])("%s", async (_n, over, expected) => {
    use({ tables: { consultants: { data: [c(over)] } } })
    expect((await listConsultants())[0]).toMatchObject(expected)
  })
  it("listConsultants returns only active consultants, best rated first, and [] for null data", async () => {
    const sb = use({ tables: { consultants: { data: null } } })
    expect(await listConsultants()).toEqual([])
    const calls = sb.from.mock.results[0]!.value.calls
    expect(calls).toContainEqual(["eq", ["is_active", true]])
    expect(calls).toContainEqual(["order", ["rating", { ascending: false }]])
  })
  it("a database error is thrown (the page shows its error boundary), never swallowed into an empty list", async () => {
    use({ tables: { consultants: { error: new Error("db down") } } })
    await expect(listConsultants()).rejects.toThrow("db down")
    await expect(getConsultant("meera")).rejects.toThrow("db down")
  })
  it.each([[""], ["unknown"], ["MEERA"], ["meera'; drop table consultants;--"], ["../meera"]])("getConsultant(%j) is null when nothing matches", async (slug) => {
    const sb = use({ tables: { consultants: { data: null } } })
    expect(await getConsultant(slug)).toBeNull()
    expect(sb.from.mock.results[0]!.value.calls).toContainEqual(["eq", ["slug", slug]])
  })
})

describe("question queries edges", () => {
  it.each([
    ["the product allows 3", { products: { free_questions: 3 } }, 3],
    ["the product allows none", { products: { free_questions: 0 } }, 0],
    ["no product relation", { products: null }, 1],
    ["no order row", null, 1],
  ])("free question limit when %s is %d", async (_n, data, expected) => {
    use({ tables: { orders: { data } } })
    expect(await getFreeQuestionLimit("o1")).toBe(expected)
  })
  it("no report means no threads and no storage calls", async () => {
    const sb = use({ tables: { reports: { data: null } } })
    expect(await getQuestionThreads("o1")).toEqual({ threads: [], reportId: null })
    expect(sb.storage.from).not.toHaveBeenCalled()
  })
  it("a report with no questions does not sign anything", async () => {
    const sb = use({ tables: { reports: { data: { id: "r1" } }, questions: { data: [] } } })
    expect(await getQuestionThreads("o1")).toEqual({ threads: [], reportId: "r1" })
    expect(sb.storage.from).not.toHaveBeenCalled()
  })
  it("null questions data is treated as none", async () => {
    use({ tables: { reports: { data: { id: "r1" } }, questions: { data: null } } })
    expect((await getQuestionThreads("o1")).threads).toEqual([])
  })
  it("signs every attachment once, attaches URLs to the right question or reply, and leaves others null", async () => {
    const sb = use({
      tables: {
        reports: { data: { id: "r1" } },
        questions: {
          data: [
            { id: "q1", body: "a", status: "answered", created_at: "2026-01-01", attachment_path: "u/q1.png", question_replies: [
              { id: "r-late", body: "later", created_at: "2026-01-03", attachment_path: null },
              { id: "r-early", body: "earlier", created_at: "2026-01-02", attachment_path: "staff/r.pdf" },
            ] },
            { id: "q2", body: "b", status: "open", created_at: "2026-01-04", attachment_path: null, question_replies: [] },
          ],
        },
      },
    })
    const { threads } = await getQuestionThreads("o1")
    const storage = sb.storage.from.mock.results[0]!.value
    expect(storage.createSignedUrls).toHaveBeenCalledWith(["u/q1.png", "staff/r.pdf"], 3600)
    expect(threads[0]!.attachment_url).toBe("https://signed.test/u/q1.png")
    expect(threads[0]!.replies.map((r) => r.id)).toEqual(["r-early", "r-late"]) // replies are chronological
    expect(threads[0]!.replies[0]!.attachment_url).toBe("https://signed.test/staff/r.pdf")
    expect(threads[0]!.replies[1]!.attachment_url).toBeNull()
    expect(threads[1]).toMatchObject({ attachment_url: null, replies: [] })
  })
  it("an attachment that could not be signed shows no link rather than a broken one", async () => {
    const sb = use({
      tables: {
        reports: { data: { id: "r1" } },
        questions: { data: [{ id: "q1", body: "a", status: "open", created_at: "x", attachment_path: "u/gone.png", question_replies: [] }] },
      },
    })
    sb.storage.from.mockReturnValue({ createSignedUrls: jest.fn(async () => ({ data: null, error: { message: "x" } })) } as never)
    expect((await getQuestionThreads("o1")).threads[0]!.attachment_url).toBeNull()
  })
  it("does not mutate the rows it was given when sorting replies", async () => {
    const replies = [
      { id: "b", body: "", created_at: "2", attachment_path: null },
      { id: "a", body: "", created_at: "1", attachment_path: null },
    ]
    use({ tables: { reports: { data: { id: "r1" } }, questions: { data: [{ id: "q", body: "", status: "open", created_at: "0", attachment_path: null, question_replies: replies }] } } })
    await getQuestionThreads("o1")
    expect(replies.map((r) => r.id)).toEqual(["b", "a"])
  })
})
