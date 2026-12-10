import { render, screen, within } from "@testing-library/react"
import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockUserId = jest.fn()
const mockReports = jest.fn()
const mockReportCard = jest.fn()
const mockConsultant = jest.fn()
const mockBooking = jest.fn()
const mockLimit = jest.fn()
const mockThreads = jest.fn()
const mockRealtime = jest.fn()
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../../lib/auth/user", () => ({ requireUserId: (...a: unknown[]) => mockUserId(...a) }))
jest.mock("../../lib/queries/reports", () => ({ listReports: (...a: unknown[]) => mockReports(...a), getReportCard: (...a: unknown[]) => mockReportCard(...a) }))
jest.mock("../../lib/queries/consultants", () => ({ getConsultant: (...a: unknown[]) => mockConsultant(...a), listConsultants: jest.fn() }))
jest.mock("../../lib/queries/bookings", () => ({ getBooking: (...a: unknown[]) => mockBooking(...a) }))
jest.mock("../../lib/queries/questions", () => ({ getFreeQuestionLimit: (...a: unknown[]) => mockLimit(...a), getQuestionThreads: (...a: unknown[]) => mockThreads(...a) }))
jest.mock("../../components/site-header", () => ({ SiteHeader: () => <header>site header</header> }))
jest.mock("../../components/realtime-refresh", () => ({ RealtimeRefresh: (p: unknown) => (mockRealtime(p), null) }))
jest.mock("../../components/reports/reports-list", () => ({ ReportsList: ({ reports }: { reports: unknown[] }) => <p>{`${reports.length} reports`}</p> }))
jest.mock("../../components/reports/ask-question", () => ({ AskQuestion: ({ freeLeft, report }: { freeLeft: number; report: { title: string } }) => <p>{`ask ${freeLeft} for ${report.title}`}</p> }))
jest.mock("../../components/order/order-context", () => ({ OrderProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
jest.mock("../../components/order/add-compass", () => ({ AddCompass: ({ orderId, initial }: { orderId: string; initial: object }) => <p>{`compass ${orderId} ${JSON.stringify(initial)}`}</p> }))
jest.mock("../../components/order/add-location", () => ({ AddLocation: ({ orderId }: { orderId: string }) => <p>{`location form ${orderId}`}</p> }))
jest.mock("../../components/order/property-details", () => ({ PropertyDetailsStep: ({ initialName }: { initialName: string }) => <p>{`details for [${initialName}]`}</p> }))
jest.mock("../../components/landing/landing-page", () => ({ LandingPage: () => <p>landing</p> }))
jest.mock("../../components/consultants/avatar", () => ({ ConsultantAvatar: () => <span>avatar</span> }))

import ConsultantProfilePage from "../consultants/[id]/page"
import BookingConfirmedPage from "../consultants/[id]/confirmed/page"
import Home, { metadata, viewport } from "../page"
import InvoicePage from "../reports/[id]/invoice/page"
import LocationPage from "../reports/[id]/location/page"
import AskPage from "../reports/[id]/ask/page"
import PropertyDetailsPage from "../order/property-details/page"
import QuestionDetailsPage from "../reports/[id]/questions/page"
import ReportPage from "../reports/[id]/page"
import ReportsPage from "../reports/page"
import SubmittedPage from "../order/submitted/page"

const ID = "00000000-0000-4000-8000-000000000001"
const params = <T,>(v: T) => ({ params: Promise.resolve(v) })
const show = async (p: Promise<React.ReactNode> | React.ReactNode) => render(<>{await p}</>)
const redirectsTo = (p: Promise<unknown>, url: string) => expect(p).rejects.toThrow(`NEXT_REDIRECT:${url}`)
const notFound = (p: Promise<unknown>) => expect(p).rejects.toThrow("NEXT_NOT_FOUND")
const report = (over: object = {}) => ({ id: ID, title: "Villa", location: "Mohali, Punjab", propertyType: "residential", status: "completed", image: "/i.jpg", deliveredAt: "2026-03-05T10:00:00Z", ...over })

beforeEach(() => {
  jest.clearAllMocks()
  mockUserId.mockResolvedValue("user-9")
})

describe("home page metadata (edge)", () => {
  it("has a title, a description of sane length and matching Open Graph tags", () => {
    // The home page title is absolute (no "| Total Vastu" template), leads with the main search phrase and fits Google's ~60 characters.
    const title = (metadata.title as { absolute: string }).absolute
    expect(title).toMatch(/^Online Vastu Consultant.*\| Total Vastu$/)
    expect(title.length).toBeLessThanOrEqual(60)
    expect(String(metadata.description).length).toBeGreaterThan(50)
    expect(String(metadata.description).length).toBeLessThanOrEqual(160)
    expect(metadata.alternates?.canonical).toBe("/")
    expect(metadata.openGraph).toMatchObject({ type: "website", siteName: "Total Vastu", locale: "en_IN" })
    expect(viewport.themeColor).toMatch(/^#[0-9a-f]{6}$/i)
  })
  it("renders without needing a session", () => {
    expect(() => Home()).not.toThrow()
    expect(mockUserId).not.toHaveBeenCalled()
  })
})

describe("reports page (edge)", () => {
  it("watches only the signed-in customer's orders for live updates", async () => {
    mockReports.mockResolvedValue([])
    await show(ReportsPage())
    expect(mockRealtime).toHaveBeenCalledWith(expect.objectContaining({ channel: "reports:user-9", watch: [{ table: "orders", filter: "user_id=eq.user-9" }] }))
    expect(screen.getByText("0 reports")).toBeInTheDocument()
  })
  it("a missing session is stopped before any data is read", async () => {
    mockUserId.mockRejectedValue(new Error("NEXT_REDIRECT:/sign-in?next=%2Freports"))
    await redirectsTo(ReportsPage(), "/sign-in?next=%2Freports")
    expect(mockReports).not.toHaveBeenCalled()
  })
  it("a database failure is not swallowed into an empty list", async () => {
    mockReports.mockRejectedValue(new Error("db down"))
    await expect(ReportsPage()).rejects.toThrow("db down")
  })
})

describe("report page (edge)", () => {
  const open = async (file: object | null, over: object = {}) => {
    mockReportCard.mockResolvedValue(report(over))
    mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: file } } }))
    await show(ReportPage(params({ id: ID })))
  }

  it.each([
    ["0 bytes", 0, "PDF format • Secured"],
    ["1 MiB", 1048576, "PDF format (1.0 MB)"],
    ["1.5 MiB", 1572864, "PDF format (1.5 MB)"],
    ["a 120 MiB scan", 125829120, "PDF format (120.0 MB)"],
    ["unknown size", null, "PDF format •"],
  ])("a %s file is labelled %p", async (_n, bytes, text) => {
    await open({ pdf_size_bytes: bytes, page_count: 4, delivered_at: "x" })
    expect(screen.getByText(new RegExp(text.replace(/[()]/g, "\\$&")))).toBeInTheDocument()
  })

  it.each([
    [null, "Comprehensive analytical assessment"],
    [0, "Comprehensive analytical assessment"],
    [1, "Comprehensive 1-page analytical assessment"],
    [48, "Comprehensive 48-page analytical assessment"],
  ])("a page count of %p reads %p", async (pages, text) => {
    await open({ pdf_size_bytes: 1, page_count: pages, delivered_at: "x" })
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it("the two sections that are not available yet are not links and say they are disabled", async () => {
    await open({ pdf_size_bytes: 1, page_count: 1, delivered_at: "x" })
    for (const title of ["View Directions Summary", "Recommended Remedies"]) {
      const row = screen.getByText(title).closest("a")!
      expect(row).not.toHaveAttribute("href")
      expect(row).toHaveAttribute("aria-disabled", "true")
    }
    expect(screen.getByText("View Report (PDF)").closest("a")).toHaveAttribute("href", `/reports/${ID}/download`)
  })

  it("links to ask, invoice and a WhatsApp chat that opens in a new tab", async () => {
    await open(null)
    expect(screen.getByRole("link", { name: /Ask for free/ })).toHaveAttribute("href", `/reports/${ID}/ask`)
    expect(screen.getByRole("link", { name: "Tax invoice" })).toHaveAttribute("href", `/reports/${ID}/invoice`)
    const talk = screen.getByRole("link", { name: "Talk To Consultants" })
    expect(talk.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/919309005400/)
    expect(talk).toHaveAttribute("target", "_blank")
  })

  it("an industrial property is badged as such with its location", async () => {
    await open(null, { propertyType: "industrial", location: "Delhi, Delhi" })
    expect(screen.getByText("Delhi, Delhi • Industrial")).toBeInTheDocument()
  })

  it("the delivery date is shown in India time even when the UTC date differs", async () => {
    await open(null, { deliveredAt: "2026-03-05T20:30:00Z" })
    expect(screen.getByText("6 Mar 2026")).toBeInTheDocument()
  })

  it("watches that one order for status changes", async () => {
    await open(null)
    expect(mockRealtime).toHaveBeenCalledWith(expect.objectContaining({ channel: `report:${ID}`, watch: [{ table: "orders", filter: `id=eq.${ID}` }] }))
  })

  it.each(["1; drop table orders", "../../etc/passwd", "00000000-0000-4000-8000-00000000000g", ID + "0", ""])("a malformed id %p is a 404 before any query", async (id) => {
    await notFound(ReportPage(params({ id })))
    expect(mockReportCard).not.toHaveBeenCalled()
  })
})

describe("ask and questions pages (edge)", () => {
  it.each([
    [3, 0, "ask 3 for Villa"],
    [3, 2, "ask 1 for Villa"],
    [1, 0, "ask 1 for Villa"],
  ])("a limit of %i with %i asked offers the form with the right remaining count", async (limit, asked, text) => {
    mockReportCard.mockResolvedValue(report())
    mockLimit.mockResolvedValue(limit)
    mockThreads.mockResolvedValue({ threads: Array.from({ length: asked }, (_, i) => ({ id: `q${i}` })), reportId: "r" })
    await show(AskPage(params({ id: ID })))
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it("more questions than the limit (limit lowered later) still sends the customer to their thread", async () => {
    mockReportCard.mockResolvedValue(report())
    mockLimit.mockResolvedValue(1)
    mockThreads.mockResolvedValue({ threads: [{ id: "a" }, { id: "b" }, { id: "c" }], reportId: "r" })
    await redirectsTo(AskPage(params({ id: ID })), `/reports/${ID}/questions`)
  })

  const thread = (id: string, over: object = {}) => ({ id, body: `Question ${id}`, status: "open", created_at: "2026-03-05T10:00:00Z", attachment_url: null, replies: [], ...over })
  const questions = async (threads: object[], limit: number) => {
    mockReportCard.mockResolvedValue(report())
    mockLimit.mockResolvedValue(limit)
    mockThreads.mockResolvedValue({ threads, reportId: "r1" })
    await show(QuestionDetailsPage(params({ id: ID })))
  }

  it("each unanswered question gets its own 'reviewing' notice and answered ones do not", async () => {
    await questions([thread("a"), thread("b", { replies: [{ id: "r", body: "Answer b", created_at: "2026-03-06T10:00:00Z", attachment_url: null }] }), thread("c")], 5)
    expect(screen.getAllByText(/Our Vastu specialist is reviewing/)).toHaveLength(2)
    expect(screen.getByText("Answer b")).toBeInTheDocument()
  })

  it("several replies to one question are all shown in order", async () => {
    const replies = ["First", "Second", "Third"].map((body, i) => ({ id: `r${i}`, body, created_at: "2026-03-06T10:00:00Z", attachment_url: null }))
    await questions([thread("a", { replies })], 5)
    expect(screen.getAllByText("Team Response")).toHaveLength(3)
    const text = document.body.textContent!
    expect(text.indexOf("First")).toBeLessThan(text.indexOf("Second"))
    expect(text.indexOf("Second")).toBeLessThan(text.indexOf("Third"))
  })

  it("questions and replies keep line breaks and show markup as plain text", async () => {
    await questions([thread("a", { body: "Line one\nLine two <img src=x onerror=alert(1)>", replies: [{ id: "r", body: "Reply 🙏\n\nSecond paragraph", created_at: "2026-03-06T10:00:00Z", attachment_url: null }] })], 5)
    const q = screen.getByText(/Line one/)
    expect(q).toHaveClass("whitespace-pre-wrap")
    expect(q.textContent).toContain("<img src=x onerror=alert(1)>")
    expect(document.querySelector("img[src=x]")).toBeNull()
    expect(screen.getByText(/Second paragraph/)).toHaveClass("whitespace-pre-wrap")
  })

  it("attachments open in a new tab without opener access", async () => {
    await questions([thread("a", { attachment_url: "https://files.example/a.pdf", replies: [{ id: "r", body: "x", created_at: "2026-03-06T10:00:00Z", attachment_url: "https://files.example/ref.pdf" }] })], 5)
    for (const name of ["View attachment", "View reference"]) {
      const a = screen.getByRole("link", { name })
      expect(a).toHaveAttribute("target", "_blank")
      expect(a.getAttribute("rel")).toMatch(/noopener/)
    }
  })

  it("while allowance remains there is no limit banner and no consultation upsell", async () => {
    await questions([thread("a")], 3)
    expect(screen.queryByText(/exhausted/)).toBeNull()
    expect(screen.queryByRole("link", { name: /Book a Live Consultation/ })).toBeNull()
  })

  it("the exhausted banner offers WhatsApp consultation links", async () => {
    await questions([thread("a")], 1)
    expect(screen.getByText("Free follow-up questions exhausted")).toBeInTheDocument()
    for (const name of [/Book a Live Consultation/, /Book Consultation/]) expect(screen.getByRole("link", { name })).toHaveAttribute("href", expect.stringContaining("wa.me/919309005400"))
  })

  // BUG: app/reports/[id]/questions/page.tsx:104 prints LIMIT {threads.length}/{limit}; with 3 questions asked and a limit that was
  // lowered to 2 it shows "LIMIT 3/2 USED". Fix: Math.min(threads.length, limit).
  it.failing("the used counter never exceeds the limit", async () => {
    await questions([thread("a"), thread("b"), thread("c")], 2)
    expect(screen.getByText("LIMIT 2/2 USED")).toBeInTheDocument()
  })
})

describe("order submitted page (edge)", () => {
  const row = (over: object = {}) => ({
    id: ID, order_number: "VST-9", status: "paid", amount_paise: 299900, expected_delivery_at: null,
    compass_entrance_deg: 1, compass_center_deg: 2, compass_last_wall_deg: 3,
    properties: { name: "Villa", city: "Mohali", state: null, latitude: 30.7 }, ...over,
  })
  const open = async (order: object | null, events: object[] | null = []) => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { orders: { data: order }, order_events: { data: events } } }))
    await show(SubmittedPage({ searchParams: Promise.resolve({ order: ID }) }))
  }

  it.each([
    ["an array of ids (?order=a&order=b)", ["a", "b"]],
    ["an empty string", ""],
    ["an id with trailing junk", `${ID}x`],
  ])("a bad order parameter (%s) goes to the reports list", async (_n, order) => {
    await redirectsTo(SubmittedPage({ searchParams: Promise.resolve({ order: order as never }) }), "/reports")
    expect(mockServer).not.toHaveBeenCalled()
  })

  it("an upper-case id is accepted", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { orders: { data: row() }, order_events: { data: [] } } }))
    await show(SubmittedPage({ searchParams: Promise.resolve({ order: ID.toUpperCase() }) }))
    expect(screen.getByText("Report Request Submitted!")).toBeInTheDocument()
  })

  it.each([
    ["every direction and the location present", row(), [], []],
    ["a missing direction", row({ compass_center_deg: null }), ["Add compass directions"], []],
    ["no location", row({ properties: { name: "Villa", city: "Mohali", state: null, latitude: null } }), [], ["Add location"]],
    ["both missing", row({ compass_entrance_deg: null, properties: { name: "V", city: "Delhi", state: null, latitude: null } }), ["Add compass directions"], ["Add location"]],
    ["a delivered order that lacks both", row({ status: "delivered", compass_entrance_deg: null, properties: { name: "V", city: "Delhi", state: null, latitude: null } }), [], []],
  ])("%s offers the right add-on links", async (_n, order, compass, location) => {
    await open(order)
    for (const name of [...compass, ...location]) expect(screen.getByRole("link", { name })).toBeInTheDocument()
    expect(!!screen.queryByRole("link", { name: "Add compass directions" })).toBe(compass.length > 0)
    expect(!!screen.queryByRole("link", { name: "Add location" })).toBe(location.length > 0)
    if (compass.length) expect(screen.getByRole("link", { name: "Add compass directions" })).toHaveAttribute("href", `/reports/${ID}/compass`)
    if (location.length) expect(screen.getByRole("link", { name: "Add location" })).toHaveAttribute("href", `/reports/${ID}/location`)
  })

  it.each([
    ["a known city", { name: "V", city: "Delhi", state: null, latitude: 1 }, "Delhi, Delhi"],
    ["a stored state wins over the city table", { name: "V", city: "Mohali", state: "Haryana", latitude: 1 }, "Mohali, Haryana"],
    ["an unknown city has no state", { name: "V", city: "Pune", state: null, latitude: 1 }, "Pune"],
  ])("%s gives the location %p", async (_n, properties, text) => {
    await open(row({ properties }))
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it("watches this order and its events for live status changes", async () => {
    await open(row())
    expect(mockRealtime).toHaveBeenCalledWith(expect.objectContaining({
      channel: `order:${ID}`,
      watch: [{ table: "orders", filter: `id=eq.${ID}` }, { table: "order_events", filter: `order_id=eq.${ID}`, event: "INSERT" }],
    }))
  })

  it("an order with no price (free checkout) still renders its number", async () => {
    await open(row({ amount_paise: null }))
    expect(screen.getByText("Order ID #VST-9")).toBeInTheDocument()
  })

  // BUG: app/order/submitted/page.tsx:23 only bounces draft and awaiting_payment. A cancelled or refunded order is rendered as
  // "Report Request Submitted! Your payment has been confirmed". Fix: redirect those statuses (e.g. to /reports) or show a dedicated message.
  it.failing.each(["cancelled", "refunded"])("a %s order is not presented as a confirmed, in-progress request", async (status) => {
    await open(row({ status }))
    expect(screen.queryByText("Report Request Submitted!")).toBeNull()
  })
})

describe("property details page (edge)", () => {
  it.each([
    ["a saved name", { full_name: "Asha 🙏" }, "details for [Asha 🙏]"],
    ["no profile row yet", null, "details for []"],
    ["a null name", { full_name: null }, "details for []"],
  ])("prefills the customer name from %s", async (_n, data, text) => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { profiles: { data } } }))
    await show(PropertyDetailsPage())
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(mockUserId).toHaveBeenCalledWith("/order/property-details")
  })

  it("a profile lookup error stops the page instead of showing an empty name", async () => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { profiles: { error: new Error("rls") } } }))
    await expect(PropertyDetailsPage()).rejects.toThrow("rls")
  })
})

describe("add location page (edge)", () => {
  const open = (order: unknown, error: unknown = null) => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { orders: { data: order, error } } }))
    return LocationPage(params({ id: ID }))
  }

  it("is 404 for a malformed id without asking for a session", async () => {
    await notFound(LocationPage(params({ id: "nope" })))
    expect(mockUserId).not.toHaveBeenCalled()
  })

  it("needs a session and returns to this page afterwards", async () => {
    await show(open({ status: "paid", properties: { latitude: null } }))
    expect(mockUserId).toHaveBeenCalledWith(`/reports/${ID}/location`)
  })

  it("a paid order with no location shows the one-time form and a way back", async () => {
    await show(open({ status: "report_preparation", properties: { latitude: null } }))
    expect(screen.getByText(`location form ${ID}`)).toBeInTheDocument()
    expect(screen.getByText(/can be saved once and can't be changed/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to order status" })).toHaveAttribute("href", `/order/submitted?order=${ID}`)
  })

  it.each([
    ["a location already saved", { status: "paid", properties: { latitude: 30.7 } }],
    ["a draft order", { status: "draft", properties: { latitude: null } }],
    ["a delivered order", { status: "delivered", properties: { latitude: null } }],
    ["a refunded order", { status: "refunded", properties: { latitude: null } }],
    ["an order with no property", { status: "paid", properties: null }],
  ])("%s goes back to the order status page", async (_n, order) => {
    await redirectsTo(open(order), `/order/submitted?order=${ID}`)
  })

  it("someone else's (invisible) order is a 404 and a database error is raised", async () => {
    await notFound(open(null))
    await expect(open(null, new Error("db down"))).rejects.toThrow("db down")
  })
})

describe("invoice page (edge)", () => {
  const inv = (over: object = {}) => ({ invoice_no: "INV-2026-1", buyer_name: "Anil", buyer_phone: "+919876543210", description: "Vastu report", taxable_paise: 100, tax_rate_bp: 1800, tax_paise: 18, total_paise: 118, issued_at: "2026-03-05T20:30:00Z", ...over })
  const open = async (over: object = {}) => {
    mockServer.mockResolvedValue(fakeSupabase({ tables: { invoices: { data: inv(over) } } }))
    await show(InvoicePage(params({ id: ID })))
  }

  it.each([
    [0, "GST @ 0% (included in price)"],
    [500, "GST @ 5% (included in price)"],
    [1800, "GST @ 18% (included in price)"],
    [1850, "GST @ 18.50% (included in price)"],
    [25, "GST @ 0.25% (included in price)"],
  ])("a tax rate of %i basis points reads %p", async (bp, text) => {
    await open({ tax_rate_bp: bp })
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it("small paise amounts keep two decimals (unlike the checkout panel)", async () => {
    await open()
    expect(screen.getByText("₹1.00")).toBeInTheDocument()
    expect(screen.getByText("₹0.18")).toBeInTheDocument()
    expect(screen.getByText("₹1.18")).toBeInTheDocument()
  })

  it("the date is the Indian date of issue", async () => {
    await open()
    expect(screen.getByText("6 Mar 2026")).toBeInTheDocument()
  })

  it("the buyer's phone is shown when there is one and a unicode description is kept", async () => {
    await open({ description: "वास्तु रिपोर्ट – Villa 🏡" })
    expect(screen.getByText("+919876543210")).toBeInTheDocument()
    expect(screen.getByText("वास्तु रिपोर्ट – Villa 🏡")).toBeInTheDocument()
  })

  it("has a print button that is hidden when printing", async () => {
    await open()
    expect(screen.getByRole("button", { name: /Print/ }).closest("div")).toHaveClass("print:hidden")
  })
})

describe("consultant pages (edge)", () => {
  const consultant = (over: object = {}) => ({
    id: "meera", uuid: "c-uuid", name: "Dr. Meera", rating: 4.8, reviews: 3, categories: ["Residential"], expertise: ["Vedic", "Vastu 🏡"], about: "About <b>me</b>",
    yearsExperience: "15+", consultations: "1K+", fee: 1500, durationMins: 45, highlights: [], tags: [], ...over,
  })

  it("a profile shows the fee with its duration, the expertise chips and the about text as plain text", async () => {
    mockConsultant.mockResolvedValue(consultant())
    await show(ConsultantProfilePage(params({ id: "meera" })))
    expect(screen.getByText("₹1,500")).toBeInTheDocument()
    expect(screen.getByText("(45 minutes)")).toBeInTheDocument()
    expect(within(screen.getByText("Areas of Expertise").nextElementSibling as HTMLElement).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Vedic", "Vastu 🏡"])
    expect(screen.getByText("About <b>me</b>")).toBeInTheDocument()
    expect(document.querySelector("section b")).toBeNull()
  })

  it("a profile with no expertise listed has an empty list rather than a crash", async () => {
    mockConsultant.mockResolvedValue(consultant({ expertise: [] }))
    await show(ConsultantProfilePage(params({ id: "meera" })))
    expect(screen.getByText("Areas of Expertise")).toBeInTheDocument()
  })

  describe("booking confirmation", () => {
    const booking = (over: object = {}) => ({ id: ID, consultant_id: "c-uuid", status: "confirmed", starts_at: "2026-05-01T10:00:00Z", ends_at: "2026-05-01T10:45:00Z", meet_url: null, ...over })
    const open = async (b: object) => {
      mockConsultant.mockResolvedValue(consultant())
      mockBooking.mockResolvedValue(b)
      await show(BookingConfirmedPage({ ...params({ id: "meera" }), searchParams: Promise.resolve({ booking: ID }) }))
    }

    it("shows the date and the IST range with the duration", async () => {
      await open(booking())
      expect(screen.getByText("Fri, 1 May 2026")).toBeInTheDocument()
      expect(screen.getByText("3:30 PM - 4:15 PM IST (45 mins)")).toBeInTheDocument()
    })

    it("the calendar file names the consultant without breaking the iCalendar line", async () => {
      mockConsultant.mockResolvedValue(consultant({ name: "Dr. A, B; C" }))
      mockBooking.mockResolvedValue(booking())
      await show(BookingConfirmedPage({ ...params({ id: "meera" }), searchParams: Promise.resolve({ booking: ID }) }))
      const href = screen.getByRole("link", { name: /Add to Calendar/ }).getAttribute("href")!
      const ics = decodeURIComponent(href.replace("data:text/calendar;charset=utf-8,", ""))
      expect(ics).toContain("SUMMARY:Vastu consultation with Dr. A  B  C")
      expect(ics).toContain("DTSTART:20260501T100000Z")
      expect(ics).toContain("DTEND:20260501T104500Z")
    })

    it("the call link opens in a new tab without opener access", async () => {
      await open(booking({ meet_url: "https://meet.example/abc" }))
      const link = screen.getByRole("link", { name: "Join video call" })
      expect(link).toHaveAttribute("target", "_blank")
      expect(link.getAttribute("rel")).toMatch(/noopener/)
    })

    it("a javascript: call link never carries the script (React replaces it with an error-throwing stub)", async () => {
      await open(booking({ meet_url: "javascript:alert(1)" }))
      expect(screen.getByRole("link", { name: "Join video call" }).getAttribute("href")).not.toContain("alert(1)")
    })

    it.each([["no_show"], ["pending_payment"], ["cancelled"]])("a %s booking is never shown as confirmed", async (status) => {
      mockConsultant.mockResolvedValue(consultant())
      mockBooking.mockResolvedValue(booking({ status }))
      await expect(BookingConfirmedPage({ ...params({ id: "meera" }), searchParams: Promise.resolve({ booking: ID }) })).rejects.toThrow(/NEXT_REDIRECT/)
    })
  })
})
