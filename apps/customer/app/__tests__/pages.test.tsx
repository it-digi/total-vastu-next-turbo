import { render, screen } from "@testing-library/react"
import { fakeSupabase } from "../../test-utils/supabase"

const mockServer = jest.fn()
const mockUserId = jest.fn()
const mockReports = jest.fn()
const mockReportCard = jest.fn()
const mockConsultant = jest.fn()
const mockConsultants = jest.fn()
const mockBooking = jest.fn()
const mockLimit = jest.fn()
const mockThreads = jest.fn()
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../../lib/auth/user", () => ({ requireUserId: (...a: unknown[]) => mockUserId(...a) }))
jest.mock("../../lib/queries/reports", () => ({ listReports: (...a: unknown[]) => mockReports(...a), getReportCard: (...a: unknown[]) => mockReportCard(...a) }))
jest.mock("../../lib/queries/consultants", () => ({ getConsultant: (...a: unknown[]) => mockConsultant(...a), listConsultants: (...a: unknown[]) => mockConsultants(...a) }))
jest.mock("../../lib/queries/bookings", () => ({ getBooking: (...a: unknown[]) => mockBooking(...a) }))
jest.mock("../../lib/queries/questions", () => ({ getFreeQuestionLimit: (...a: unknown[]) => mockLimit(...a), getQuestionThreads: (...a: unknown[]) => mockThreads(...a) }))
jest.mock("../../components/site-header", () => ({ SiteHeader: () => <header>site header</header> }))
jest.mock("../../components/realtime-refresh", () => ({ RealtimeRefresh: () => null }))
jest.mock("../../components/reports/reports-list", () => ({ ReportsList: ({ reports }: { reports: unknown[] }) => <p>{`${reports.length} reports`}</p> }))
jest.mock("../../components/reports/ask-question", () => ({ AskQuestion: ({ freeLeft }: { freeLeft: number }) => <p>{`ask ${freeLeft}`}</p> }))
jest.mock("../../components/consultants/consultant-list", () => ({ ConsultantList: ({ consultants }: { consultants: unknown[] }) => <p>{`${consultants.length} consultants`}</p> }))
jest.mock("../../components/consultants/schedule", () => ({ Schedule: () => <p>schedule</p> }))
jest.mock("../../components/consultants/appointment-review", () => ({ AppointmentReview: () => <p>appointment review</p> }))
jest.mock("../../components/order/order-context", () => ({ OrderProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
jest.mock("../../components/order/add-compass", () => ({ AddCompass: ({ initial }: { initial: object }) => <p>{`add compass ${JSON.stringify(initial)}`}</p> }))
jest.mock("../../components/order/property-type", () => ({ PropertyTypeStep: () => <p>type step</p> }))
jest.mock("../../components/order/property-details", () => ({ PropertyDetailsStep: () => <p>details step</p> }))
jest.mock("../../components/order/floor-plan", () => ({ FloorPlanStep: () => <p>floor plan step</p> }))
jest.mock("../../components/order/review", () => ({ ReviewStep: () => <p>review step</p> }))
jest.mock("../../components/auth/phone-sign-in", () => ({ PhoneSignIn: () => <p>sign in form</p> }))
jest.mock("../../components/auth/phone-verification", () => ({ PhoneVerification: () => <p>verify form</p> }))
jest.mock("../../components/delete-account-form", () => ({ DeleteAccountForm: () => <p>delete form</p> }))
jest.mock("next/font/google", () => ({ Inter: () => ({ variable: "inter" }), Plus_Jakarta_Sans: () => ({ variable: "jakarta" }), Fraunces: () => ({ variable: "fraunces" }) }))
jest.mock("../../components/landing/landing-page", () => ({ LandingPage: () => <p>landing</p> }))

import AccountPage from "../account/page"
import AddCompassPage from "../reports/[id]/compass/page"
import ConsultantsPage from "../consultants/page"
import ConsultantProfilePage from "../consultants/[id]/page"
import BookingConfirmedPage from "../consultants/[id]/confirmed/page"
import AppointmentReviewPage from "../consultants/[id]/review/page"
import SchedulePage from "../consultants/[id]/schedule/page"
import RootLayout from "../layout"
import OrderLayout from "../order/layout"
import FloorPlanPage from "../order/floor-plan/page"
import PropertyDetailsPage from "../order/property-details/page"
import PropertyTypePage from "../order/property-type/page"
import ReviewPage from "../order/review/page"
import SubmittedPage from "../order/submitted/page"
import Home from "../page"
import ReportsPage from "../reports/page"
import ReportPage from "../reports/[id]/page"
import AskPage from "../reports/[id]/ask/page"
import InvoicePage from "../reports/[id]/invoice/page"
import QuestionDetailsPage from "../reports/[id]/questions/page"
import SignInPage from "../sign-in/page"
import VerifyPage from "../sign-in/verify/page"

const ID = "00000000-0000-4000-8000-000000000001"
const BK = "00000000-0000-4000-8000-000000000002"
const params = <T,>(v: T) => ({ params: Promise.resolve(v) })
const env = { ...process.env }
beforeEach(() => jest.clearAllMocks())
afterEach(() => (process.env = { ...env }))

const redirectsTo = (p: Promise<unknown>, url: string) => expect(p).rejects.toThrow(`NEXT_REDIRECT:${url}`)
const notFound = (p: Promise<unknown>) => expect(p).rejects.toThrow("NEXT_NOT_FOUND")
const show = async (p: Promise<React.ReactNode> | React.ReactNode) => render(<>{await p}</>)

const report = (over: object = {}) => ({ id: ID, title: "Villa", location: "Mohali, Punjab", propertyType: "residential", status: "completed", image: "/i.jpg", deliveredAt: "2026-03-05T10:00:00Z", ...over })
const consultant = (over: object = {}) => ({
  id: "meera", uuid: "c-uuid", name: "Dr. Meera", rating: 4.8, reviews: 3, categories: ["Residential", "Commercial", "Industrial"], expertise: ["Vedic"], about: "About me",
  yearsExperience: "15+", consultations: "1K+", fee: 1500, durationMins: 45, highlights: [], tags: [], ...over,
})

describe("simple pages", () => {
  it("home, sign-in, verify, account and the order steps render their component", async () => {
    await show(Home())
    expect(screen.getByText("landing")).toBeInTheDocument()
    await show(SignInPage())
    expect(screen.getByText("sign in form")).toBeInTheDocument()
    await show(VerifyPage())
    expect(screen.getByText("verify form")).toBeInTheDocument()
    await show(AccountPage())
    expect(screen.getByText("delete form")).toBeInTheDocument()
    mockServer.mockReturnValue(fakeSupabase({ tables: { profiles: { data: { full_name: "Asha" } } } }))
    for (const [Page, text] of [[PropertyTypePage, "type step"], [PropertyDetailsPage, "details step"], [FloorPlanPage, "floor plan step"], [ReviewPage, "review step"]] as const) {
      await show(Page())
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    await show(OrderLayout({ children: <p>child</p> }))
    expect(screen.getByText("child")).toBeInTheDocument()
  })
  it("the root layout wraps the app", () => {
    const html = RootLayout({ children: <p>app</p> })
    expect(html.type).toBe("html")
    expect(html.props.lang).toBe("en-IN")
  })
})

describe("add compass after payment", () => {
  const order = { status: "paid", compass_entrance_deg: 90, compass_entrance_cardinal: "E", compass_center_deg: null, compass_center_cardinal: null, compass_last_wall_deg: null, compass_last_wall_cardinal: null }
  const open = (data: unknown, error: unknown = null) => {
    mockUserId.mockResolvedValue("u1")
    mockServer.mockReturnValue(fakeSupabase({ tables: { orders: { data, error } } }))
    return AddCompassPage(params({ id: ID }))
  }

  it("shows the saved directions and the empty slots", async () => {
    await show(open(order))
    expect(screen.getByText(/add compass/)).toHaveTextContent('"entrance":{"deg":90,"cardinal":"E"},"center":null')
    expect(mockUserId).toHaveBeenCalledWith(`/reports/${ID}/compass`)
  })
  it("sends a complete, unpaid or delivered order back to its status page", async () => {
    for (const over of [{ compass_center_deg: 1, compass_last_wall_deg: 2 }, { status: "draft" }, { status: "delivered" }]) {
      await redirectsTo(open({ ...order, ...over }), `/order/submitted?order=${ID}`)
    }
  })
  it("is not found for a bad id or someone else's order, and surfaces a database error", async () => {
    await notFound(AddCompassPage(params({ id: "nope" })))
    await notFound(open(null))
    await expect(open(null, new Error("db down"))).rejects.toThrow("db down")
  })
})

describe("reports", () => {
  it("the list needs a session", async () => {
    mockUserId.mockResolvedValue("u1")
    mockReports.mockResolvedValue([report(), report()])
    await show(ReportsPage())
    expect(screen.getByText("2 reports")).toBeInTheDocument()
    expect(mockUserId).toHaveBeenCalledWith("/reports")
  })

  describe("a report", () => {
    const view = (over: { file?: object | null } = {}) => {
      mockServer.mockResolvedValue(fakeSupabase({ tables: { reports: { data: over.file === undefined ? { pdf_size_bytes: 2097152, page_count: 6, delivered_at: "x" } : over.file } } }))
    }
    it.each(["nope"])("404 for a malformed id (%p)", async (id) => notFound(ReportPage(params({ id }))))
    it("404 for a report that is not yours, and sends an unfinished one to its status page", async () => {
      mockReportCard.mockResolvedValue(null)
      await notFound(ReportPage(params({ id: ID })))
      mockReportCard.mockResolvedValue(report({ status: "in-progress" }))
      await redirectsTo(ReportPage(params({ id: ID })), `/order/submitted?order=${ID}`)
    })
    it("shows the delivered report with its size and page count", async () => {
      mockReportCard.mockResolvedValue(report())
      view()
      await show(ReportPage(params({ id: ID })))
      expect(screen.getByRole("heading", { name: "Your Vastu Report" })).toBeInTheDocument()
      expect(screen.getByText("Comprehensive 6-page analytical assessment")).toBeInTheDocument()
      expect(screen.getByText(/PDF format \(2.0 MB\)/)).toBeInTheDocument()
      expect(screen.getByRole("link", { name: /Download Report/ })).toHaveAttribute("href", `/reports/${ID}/download?dl=1`)
      expect(screen.getByText("5 Mar 2026")).toBeInTheDocument()
    })
    it("copes with a report whose file details or delivery date are unknown", async () => {
      mockReportCard.mockResolvedValue(report({ deliveredAt: null, propertyType: "industrial" }))
      view({ file: null })
      await show(ReportPage(params({ id: ID })))
      expect(screen.getByText("—")).toBeInTheDocument()
      expect(screen.getByText("Comprehensive analytical assessment")).toBeInTheDocument()
      expect(screen.getByText(/PDF format •/)).toBeInTheDocument()
    })
  })

  describe("ask", () => {
    it("404 unless the report exists and is delivered", async () => {
      await notFound(AskPage(params({ id: "x" })))
      mockReportCard.mockResolvedValue(null)
      await notFound(AskPage(params({ id: ID })))
      mockReportCard.mockResolvedValue(report({ status: "in-progress" }))
      await notFound(AskPage(params({ id: ID })))
    })
    it("offers the form while free questions remain", async () => {
      mockReportCard.mockResolvedValue(report())
      mockLimit.mockResolvedValue(2)
      mockThreads.mockResolvedValue({ threads: [{ id: "q" }], reportId: "r" })
      await show(AskPage(params({ id: ID })))
      expect(screen.getByText("ask 1")).toBeInTheDocument()
    })
    it("once the allowance is used it shows the thread", async () => {
      mockReportCard.mockResolvedValue(report())
      mockLimit.mockResolvedValue(1)
      mockThreads.mockResolvedValue({ threads: [{ id: "q" }], reportId: "r" })
      await redirectsTo(AskPage(params({ id: ID })), `/reports/${ID}/questions`)
    })
    it("a product with no free questions never bounces between ask and questions", async () => {
      mockReportCard.mockResolvedValue(report())
      mockLimit.mockResolvedValue(0)
      mockThreads.mockResolvedValue({ threads: [], reportId: "r" })
      await redirectsTo(AskPage(params({ id: ID })), "/consultants") // not /questions, which would send them straight back here
    })
  })

  describe("questions", () => {
    const thread = (over: object = {}) => ({ id: "q1", body: "Why?", status: "open", created_at: "2026-03-05T10:00:00Z", attachment_url: null, replies: [], ...over })
    it("404 for a bad id, a missing report or a report without a record", async () => {
      await notFound(QuestionDetailsPage(params({ id: "x" })))
      mockReportCard.mockResolvedValue(null)
      await notFound(QuestionDetailsPage(params({ id: ID })))
      mockReportCard.mockResolvedValue(report())
      mockLimit.mockResolvedValue(1)
      mockThreads.mockResolvedValue({ threads: [], reportId: null })
      await notFound(QuestionDetailsPage(params({ id: ID })))
    })
    it("no questions yet sends the customer to ask one", async () => {
      mockReportCard.mockResolvedValue(report())
      mockLimit.mockResolvedValue(1)
      mockThreads.mockResolvedValue({ threads: [], reportId: "r" })
      await redirectsTo(QuestionDetailsPage(params({ id: ID })), `/reports/${ID}/ask`)
    })
    it("shows the waiting state, replies and attachments, and the limit banner when exhausted", async () => {
      mockReportCard.mockResolvedValue(report())
      mockLimit.mockResolvedValue(2)
      mockThreads.mockResolvedValue({
        reportId: "r",
        threads: [
          thread({ attachment_url: "https://a" }),
          thread({ id: "q2", body: "And?", replies: [{ id: "r1", body: "Answer", created_at: "2026-03-06T10:00:00Z", attachment_url: "https://ref" }] }),
        ],
      })
      await show(QuestionDetailsPage(params({ id: ID })))
      expect(screen.getByText(/Our Vastu specialist is reviewing/)).toBeInTheDocument()
      expect(screen.getByText("Answer")).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "View attachment" })).toHaveAttribute("href", "https://a")
      expect(screen.getByRole("link", { name: "View reference" })).toHaveAttribute("href", "https://ref")
      expect(screen.getByText("LIMIT 2/2 USED")).toBeInTheDocument()
    })
    it("with allowance left there is no limit banner", async () => {
      mockReportCard.mockResolvedValue(report())
      mockLimit.mockResolvedValue(3)
      mockThreads.mockResolvedValue({ reportId: "r", threads: [thread({ replies: [{ id: "r1", body: "Hi", created_at: "2026-03-06T10:00:00Z", attachment_url: null }] })] })
      await show(QuestionDetailsPage(params({ id: ID })))
      expect(screen.queryByText(/exhausted/)).toBeNull()
    })
  })

  describe("invoice", () => {
    const inv = (over: object = {}) => ({ invoice_no: "INV-1", buyer_name: "Anil", buyer_phone: "+9198", description: "Vastu report", taxable_paise: 254068, tax_rate_bp: 1800, tax_paise: 45732, total_paise: 299800, issued_at: "2026-03-05T10:00:00Z", ...over })
    it("404 for a bad id or an invoice that is not yours", async () => {
      await notFound(InvoicePage(params({ id: "x" })))
      mockServer.mockResolvedValue(fakeSupabase({ tables: { invoices: { data: null } } }))
      await notFound(InvoicePage(params({ id: ID })))
    })
    it("shows the tax breakdown with the seller details from the environment", async () => {
      process.env.SELLER_NAME = "Acme Vastu"
      process.env.SELLER_GSTIN = "22AAAAA0000A1Z5"
      process.env.SELLER_ADDRESS = "1 Main St"
      mockServer.mockResolvedValue(fakeSupabase({ tables: { invoices: { data: inv() } } }))
      await show(InvoicePage(params({ id: ID })))
      expect(screen.getByText("Acme Vastu")).toBeInTheDocument()
      expect(screen.getByText("GSTIN: 22AAAAA0000A1Z5")).toBeInTheDocument()
      expect(screen.getByText("₹2,540.68")).toBeInTheDocument()
      expect(screen.getByText("GST @ 18% (included in price)")).toBeInTheDocument()
      expect(screen.getByText("₹2,998.00")).toBeInTheDocument()
    })
    it("uses defaults for an anonymous buyer, and shows fractional tax rates", async () => {
      delete process.env.SELLER_NAME
      delete process.env.SELLER_GSTIN
      mockServer.mockResolvedValue(fakeSupabase({ tables: { invoices: { data: inv({ buyer_name: null, buyer_phone: null, tax_rate_bp: 1250 }) } } }))
      await show(InvoicePage(params({ id: ID })))
      expect(screen.getByText("Customer")).toBeInTheDocument()
      expect(screen.getByText("Total Vastu")).toBeInTheDocument()
      expect(screen.getByText("GST @ 12.50% (included in price)")).toBeInTheDocument()
    })
  })
})

describe("order submitted", () => {
  const orderRow = (over: object = {}) => ({ id: ID, order_number: "VST-9", status: "paid", amount_paise: 299900, expected_delivery_at: null, properties: { name: "Villa", city: "Mohali", state: null }, ...over })
  const submitted = (order: object | null, events: object[] | null = []) => mockServer.mockResolvedValue(fakeSupabase({ tables: { orders: { data: order }, order_events: { data: events } } }))
  const page = (order?: string) => SubmittedPage({ searchParams: Promise.resolve({ order }) })

  it("needs a valid order id", async () => {
    await redirectsTo(page(undefined), "/reports")
    await redirectsTo(page("nope"), "/reports")
  })
  it("404 when the order is not yours; unpaid orders go back to review", async () => {
    submitted(null)
    await notFound(page(ID))
    submitted(orderRow({ status: "draft" }))
    await redirectsTo(page(ID), "/order/review")
    submitted(orderRow({ status: "awaiting_payment" }))
    await redirectsTo(page(ID), "/order/review")
  })
  it("shows the timeline for a paid order, deriving the state from the city", async () => {
    submitted(orderRow(), [{ status: "paid", created_at: "2026-03-01T10:00:00Z" }])
    await show(page(ID))
    expect(screen.getByText("Report Request Submitted!")).toBeInTheDocument()
    expect(screen.getByText("Mohali, Punjab")).toBeInTheDocument()
  })
  it("copes with no property and no events", async () => {
    submitted(orderRow({ properties: null }), null)
    await show(page(ID))
    expect(screen.getByText("Your property")).toBeInTheDocument()
  })
  it("a property in an unknown city shows just the city", async () => {
    submitted(orderRow({ properties: { name: "Mill", city: "Pune", state: null } }))
    await show(page(ID))
    expect(screen.getByText("Pune")).toBeInTheDocument()
  })
})

describe("consultants", () => {
  it("the directory lists everyone", async () => {
    mockConsultants.mockResolvedValue([consultant(), consultant()])
    await show(ConsultantsPage())
    expect(screen.getByText("2 consultants")).toBeInTheDocument()
  })
  it("a profile shows the details and the booking link; unknown slugs 404", async () => {
    mockConsultant.mockResolvedValue(null)
    await notFound(ConsultantProfilePage(params({ id: "nope" })))
    mockConsultant.mockResolvedValue(consultant())
    await show(ConsultantProfilePage(params({ id: "meera" })))
    expect(screen.getByRole("heading", { name: "Dr. Meera" })).toBeInTheDocument()
    expect(screen.getByText("Industrial")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Book a Session/ })).toHaveAttribute("href", "/consultants/meera/schedule")
  })
  it("a profile with a single category shows only that badge", async () => {
    mockConsultant.mockResolvedValue(consultant({ categories: ["Residential"] }))
    await show(ConsultantProfilePage(params({ id: "meera" })))
    expect(screen.queryByText("Commercial")).toBeNull()
  })
  it("schedule 404s for an unknown consultant", async () => {
    mockConsultant.mockResolvedValue(null)
    await notFound(SchedulePage(params({ id: "x" })))
    mockConsultant.mockResolvedValue(consultant())
    await show(SchedulePage(params({ id: "meera" })))
    expect(screen.getByText("schedule")).toBeInTheDocument()
  })

  describe("review", () => {
    const page = (booking?: string) => AppointmentReviewPage({ ...params({ id: "meera" }), searchParams: Promise.resolve({ booking }) })
    const booking = (over: object = {}) => ({ id: BK, consultant_id: "c-uuid", status: "pending_payment", hold_expires_at: new Date(Date.now() + 60_000).toISOString(), ...over })
    beforeEach(() => mockConsultant.mockResolvedValue(consultant()))

    it("404 for an unknown consultant; no booking goes back to the schedule", async () => {
      mockConsultant.mockResolvedValue(null)
      await notFound(page(BK))
      mockConsultant.mockResolvedValue(consultant())
      await redirectsTo(page(undefined), "/consultants/meera/schedule")
      await redirectsTo(page("nope"), "/consultants/meera/schedule")
    })
    it("404 for someone else's booking or another consultant's", async () => {
      mockBooking.mockResolvedValue(null)
      await notFound(page(BK))
      mockBooking.mockResolvedValue(booking({ consultant_id: "other" }))
      await notFound(page(BK))
    })
    it("a confirmed booking goes to its confirmation; a lapsed or odd one goes back to the schedule", async () => {
      mockBooking.mockResolvedValue(booking({ status: "confirmed" }))
      await redirectsTo(page(BK), `/consultants/meera/confirmed?booking=${BK}`)
      mockBooking.mockResolvedValue(booking({ hold_expires_at: new Date(Date.now() - 1000).toISOString() }))
      await redirectsTo(page(BK), "/consultants/meera/schedule")
      mockBooking.mockResolvedValue(booking({ hold_expires_at: null }))
      await redirectsTo(page(BK), "/consultants/meera/schedule")
      mockBooking.mockResolvedValue(booking({ status: "cancelled" }))
      await redirectsTo(page(BK), "/consultants/meera/schedule")
    })
    it("a live hold shows the review", async () => {
      mockBooking.mockResolvedValue(booking())
      await show(page(BK))
      expect(screen.getByText("appointment review")).toBeInTheDocument()
    })
  })

  describe("confirmed", () => {
    const page = (booking?: string) => BookingConfirmedPage({ ...params({ id: "meera" }), searchParams: Promise.resolve({ booking }) })
    const booking = (over: object = {}) => ({ id: BK, consultant_id: "c-uuid", status: "confirmed", starts_at: "2026-05-01T10:00:00Z", ends_at: "2026-05-01T10:45:00Z", meet_url: null, ...over })
    beforeEach(() => mockConsultant.mockResolvedValue(consultant()))

    it("404 for an unknown consultant, a bad booking id, or a booking that is not yours", async () => {
      mockConsultant.mockResolvedValue(null)
      await notFound(page(BK))
      mockConsultant.mockResolvedValue(consultant())
      await notFound(page(undefined))
      await notFound(page("nope"))
      mockBooking.mockResolvedValue(null)
      await notFound(page(BK))
      mockBooking.mockResolvedValue(booking({ consultant_id: "other" }))
      await notFound(page(BK))
    })
    it("an unpaid booking goes back to payment; a cancelled one to the schedule", async () => {
      mockBooking.mockResolvedValue(booking({ status: "pending_payment" }))
      await redirectsTo(page(BK), `/consultants/meera/review?booking=${BK}`)
      mockBooking.mockResolvedValue(booking({ status: "cancelled" }))
      await redirectsTo(page(BK), "/consultants/meera/schedule")
    })
    it("shows the session, a calendar file, and a call link when there is one", async () => {
      mockBooking.mockResolvedValue(booking({ meet_url: "https://meet.example/abc" }))
      await show(page(BK))
      expect(screen.getByText("Booking Confirmed!")).toBeInTheDocument()
      expect(screen.getByText("3:30 PM - 4:15 PM IST (45 mins)")).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Join video call" })).toHaveAttribute("href", "https://meet.example/abc")
      expect(screen.getByRole("link", { name: /Add to Calendar/ }).getAttribute("href")).toMatch(/^data:text\/calendar/)
    })
    it("explains when the call link is not ready yet; completed sessions still show", async () => {
      mockBooking.mockResolvedValue(booking({ status: "completed" }))
      await show(page(BK))
      expect(screen.getByText(/video call link will appear here/)).toBeInTheDocument()
    })
  })
})
