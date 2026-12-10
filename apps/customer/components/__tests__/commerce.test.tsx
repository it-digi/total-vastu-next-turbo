import { goToSignIn } from "../../lib/auth/expired"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { fakeSupabase, nav, query } from "../../test-utils/supabase"
import type { Consultant, Report } from "../../lib/data"
import type { BookingView } from "../../lib/queries/bookings"

const mockBrowser = jest.fn()
const mockQuote = jest.fn()
const mockPay = jest.fn()
const mockHold = jest.fn()
const mockAsk = jest.fn()
jest.mock("../../lib/auth/expired", () => ({ goToSignIn: jest.fn() }))
jest.mock("../../lib/supabase/client", () => ({ createClient: (...a: unknown[]) => mockBrowser(...a) }))
jest.mock("../../app/payments/actions", () => ({ quoteCheckout: (...a: unknown[]) => mockQuote(...a), payNow: (...a: unknown[]) => mockPay(...a) }))
jest.mock("../../app/consultants/actions", () => ({ holdSlot: (...a: unknown[]) => mockHold(...a) }))
jest.mock("../../app/reports/actions", () => ({ askQuestion: (...a: unknown[]) => mockAsk(...a) }))

import { AppointmentReview } from "../consultants/appointment-review"
import { ConsultantAvatar } from "../consultants/avatar"
import { ConsultantList } from "../consultants/consultant-list"
import { Schedule } from "../consultants/schedule"
import { PaymentPanel } from "../payments/payment-panel"
import { AskQuestion } from "../reports/ask-question"
import { ReportsList } from "../reports/reports-list"

const consultant = (over: Partial<Consultant> = {}): Consultant => ({
  id: "meera", uuid: "c-uuid", name: "Dr. Meera Sharma", rating: 4.8, reviews: 12, highlights: ["Top rated"], categories: ["Residential", "Commercial"],
  tags: ["Vedic"], expertise: [], about: "", yearsExperience: "15+", consultations: "1K+", fee: 1500, durationMins: 45, timezone: "Asia/Kolkata", ...over,
})
const report = (over: Partial<Report> = {}): Report => ({
  id: "r1", orderNumber: "VST-1", title: "Villa", location: "Mohali, Punjab", propertyType: "residential", status: "completed", note: "Delivered", image: "/i.jpg", listImage: "/l.jpg", deliveredAt: "x", ...over,
})

beforeEach(() => {
  jest.clearAllMocks()
  mockBrowser.mockReturnValue(fakeSupabase())
})

describe("PaymentPanel", () => {
  const panel = (p: Partial<React.ComponentProps<typeof PaymentPanel>> = {}) => {
    const onPaid = jest.fn()
    render(<PaymentPanel purpose="report_order" refId="o1" onPaid={onPaid} {...p} />)
    return onPaid
  }
  beforeEach(() => mockQuote.mockResolvedValue({ quote: { basePaise: 299900, discountPaise: 0, totalPaise: 299900 } }))

  it("shows the server's price and enables Pay once it has one", async () => {
    panel()
    expect(await screen.findByRole("button", { name: "Pay ₹2,999" })).toBeEnabled()
    expect(mockQuote).toHaveBeenCalledWith({ purpose: "report_order", ref: "o1" })
  })
  it("cannot pay without a reference or when disabled", async () => {
    panel({ refId: null })
    expect(screen.getByRole("button", { name: "Pay" })).toBeDisabled()
    expect(mockQuote).not.toHaveBeenCalled()
  })
  it("a disabled panel never pays", async () => {
    panel({ disabled: true })
    expect(await screen.findByRole("button", { name: "Pay ₹2,999" })).toBeDisabled()
  })
  it("shows why the quote failed", async () => {
    mockQuote.mockResolvedValue({ error: "Invalid request." })
    panel()
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid request.")
  })
  it("ignores a quote that arrives after it was unmounted", async () => {
    let resolve: (v: unknown) => void = () => undefined
    mockQuote.mockReturnValue(new Promise((r) => (resolve = r)))
    const { unmount } = render(<PaymentPanel purpose="report_order" refId="o1" onPaid={jest.fn()} />)
    unmount()
    await act(async () => resolve({ quote: { basePaise: 1, discountPaise: 0, totalPaise: 1 } }))
  })
  it("applies a coupon: the discounted total and the code are shown", async () => {
    panel()
    await screen.findByRole("button", { name: "Pay ₹2,999" })
    mockQuote.mockResolvedValue({ quote: { basePaise: 299900, discountPaise: 29990, totalPaise: 269910 } })
    await userEvent.click(screen.getByRole("button", { name: "Apply Coupon" }))
    await userEvent.type(screen.getByLabelText("Coupon code"), "welcome10")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByText("Coupon WELCOME10")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Pay ₹2,699.1" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Change Coupon" })).toBeInTheDocument()
  })
  it("a rejected coupon shows the message, an empty code does nothing", async () => {
    panel()
    await screen.findByRole("button", { name: "Pay ₹2,999" })
    await userEvent.click(screen.getByRole("button", { name: "Apply Coupon" }))
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(mockQuote).toHaveBeenCalledTimes(1)
    mockQuote.mockResolvedValue({})
    await userEvent.type(screen.getByLabelText("Coupon code"), "bad")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByText("Couldn't apply that coupon.")).toBeInTheDocument()
  })
  it("pays with the chosen method and calls onPaid once, even on a double click", async () => {
    mockPay.mockResolvedValue({ ok: true })
    const onPaid = panel()
    await userEvent.click(await screen.findByLabelText(/Credit \/ Debit Card/))
    const btn = await screen.findByRole("button", { name: "Pay ₹2,999" })
    await userEvent.dblClick(btn)
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1))
    expect(mockPay).toHaveBeenCalledTimes(1)
    expect(mockPay).toHaveBeenCalledWith({ purpose: "report_order", ref: "o1", coupon: undefined, method: "card" })
  })
  it("a failed payment shows the reason and allows another try", async () => {
    mockPay.mockResolvedValueOnce({ error: "Payment failed. You have not been charged." }).mockResolvedValueOnce({})
    const onPaid = panel()
    await userEvent.click(await screen.findByRole("button", { name: "Pay ₹2,999" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("You have not been charged")
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Payment failed.")
    expect(onPaid).not.toHaveBeenCalled()
  })
})

describe("ConsultantAvatar", () => {
  it("shows the photo, or initials without the title", () => {
    const { rerender } = render(<ConsultantAvatar consultant={consultant({ photo: "/p.jpg" })} className="x" />)
    expect(screen.getByRole("img", { name: "Dr. Meera Sharma" })).toHaveAttribute("src", "/p.jpg")
    rerender(<ConsultantAvatar consultant={consultant()} className="x" />)
    expect(screen.getByLabelText("Dr. Meera Sharma")).toHaveTextContent("MS")
    rerender(<ConsultantAvatar consultant={consultant({ name: "Acharya Ravi Kumar Singh" })} className="x" />)
    expect(screen.getByLabelText("Acharya Ravi Kumar Singh")).toHaveTextContent("RK")
  })
})

describe("ConsultantList", () => {
  const list = [consultant(), consultant({ id: "ravi", name: "Ravi", categories: ["Industrial"], listPhoto: "/l.jpg", highlights: [], tags: [] })]
  it("lists everyone, and filters by category", async () => {
    render(<ConsultantList consultants={list} />)
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2)
    await userEvent.click(screen.getByRole("tab", { name: "Industrial" }))
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Ravi"])
    expect(screen.getByRole("tab", { name: "Industrial" })).toHaveAttribute("aria-selected", "true")
    await userEvent.click(screen.getByRole("tab", { name: "All" }))
    expect(screen.getAllByRole("link", { name: "View Profile" })[0]).toHaveAttribute("href", "/consultants/meera")
    expect(screen.getAllByText("₹1,500")).toHaveLength(2)
  })
})

describe("ReportsList", () => {
  const reports = [report(), report({ id: "r2", title: "Mill", status: "in-progress", note: "Processing" })]
  it("filters between in-progress and completed, with the right actions", async () => {
    render(<ReportsList reports={reports} />)
    expect(screen.getByRole("link", { name: "View Report" })).toHaveAttribute("href", "/reports/r1")
    expect(screen.getByRole("link", { name: "Book Appointment" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Track Status" })).toHaveAttribute("href", "/order/submitted?order=r2")
    await userEvent.click(screen.getByRole("tab", { name: "In Progress" }))
    expect(screen.queryByText("Villa")).toBeNull()
    await userEvent.click(screen.getByRole("tab", { name: "Completed" }))
    expect(screen.queryByText("Mill")).toBeNull()
  })
  it("says so when a filter is empty", async () => {
    render(<ReportsList reports={[report()]} />)
    await userEvent.click(screen.getByRole("tab", { name: "In Progress" }))
    expect(screen.getByText("No reports here yet.")).toBeInTheDocument()
  })
})

describe("AskQuestion", () => {
  const file = (name: string, type: string, size = 5) => new File([new Uint8Array(size)], name, { type })
  const ask = (freeLeft = 1) => render(<AskQuestion report={report({ propertyType: "industrial" })} freeLeft={freeLeft} />)
  const type = (text: string) => userEvent.type(screen.getByLabelText("Ask a question about your report"), text)

  it("shows the allowance with correct singular/plural and the property", () => {
    const { unmount } = ask(1)
    expect(screen.getByText("1 free question available")).toBeInTheDocument()
    expect(screen.getByText("Industrial")).toBeInTheDocument()
    unmount()
    ask(2)
    expect(screen.getByText("2 free questions available")).toBeInTheDocument()
  })
  it("a suggestion fills the box, Send is off while it is empty", async () => {
    ask()
    expect(screen.getByRole("button", { name: /Send/ })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: /Agni corner/ }))
    expect(screen.getByLabelText("Ask a question about your report")).toHaveValue("Is my kitchen placement in Agni corner auspicious?")
    expect(screen.getByRole("button", { name: /Send/ })).toBeEnabled()
  })
  it("sends the question and opens the thread", async () => {
    mockAsk.mockResolvedValue({ questionId: "q1" })
    ask()
    await type("Hello?")
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/reports/r1/questions?question=q1"))
    expect(mockAsk).toHaveBeenCalledWith({ orderId: "r1", body: "Hello?", attachmentPath: undefined })
  })
  it("when the free limit is reached it still opens the thread, without a question id", async () => {
    mockAsk.mockResolvedValue({ limitReached: true })
    ask()
    await type("again")
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/reports/r1/questions"))
  })
  it("shows the server's error and lets you retry", async () => {
    mockAsk.mockResolvedValue({})
    ask()
    await type("x")
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't send your question.")
    expect(screen.getByRole("button", { name: /Send/ })).toBeEnabled()
  })
  it("rejects a wrong or oversized attachment before uploading", async () => {
    const { container } = ask()
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    await type("x")
    const u = userEvent.setup({ applyAccept: false })
    await u.upload(input, file("a.txt", "text/plain"))
    await u.click(screen.getByRole("button", { name: /Send/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Attach a PDF, JPG or PNG up to 5 MB.")
    await u.upload(input, file("big.png", "image/png", 5 * 1024 * 1024 + 1))
    await u.click(screen.getByRole("button", { name: /Send/ }))
    expect(mockAsk).not.toHaveBeenCalled()
  })
  it("uploads a valid attachment and sends its path", async () => {
    const sb = fakeSupabase()
    mockBrowser.mockReturnValue(sb)
    mockAsk.mockResolvedValue({ questionId: "q2" })
    const { container } = ask()
    await type("with file")
    await userEvent.upload(container.querySelector('input[type="file"]')!, file("plan.png", "image/png"))
    expect(screen.getByText("plan.png")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    await waitFor(() => expect(mockAsk).toHaveBeenCalled())
    expect(mockAsk.mock.calls[0]![0].attachmentPath).toMatch(/^user-1\/.+\.png$/)
  })
  it("reports a failed upload and does not send the question", async () => {
    const sb = fakeSupabase()
    sb.storage.from.mockReturnValue({ upload: jest.fn(async () => ({ error: { message: "x" } })) } as never)
    mockBrowser.mockReturnValue(sb)
    const { container } = ask()
    await type("x")
    await userEvent.upload(container.querySelector('input[type="file"]')!, file("plan.png", "image/png"))
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't upload the attachment.")
    expect(mockAsk).not.toHaveBeenCalled()
  })
  it("refuses to upload when the session has expired", async () => {
    const sb = fakeSupabase()
    sb.auth.getUser.mockResolvedValue({ data: { user: null } } as never)
    mockBrowser.mockReturnValue(sb)
    const { container } = ask()
    await type("x")
    await userEvent.upload(container.querySelector('input[type="file"]')!, file("plan.png", "image/png"))
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    await waitFor(() => expect(goToSignIn).toHaveBeenCalled())
    expect(mockAsk).not.toHaveBeenCalled()
  })
})

describe("Schedule", () => {
  const slotIso = (h: number) => {
    const d = new Date()
    d.setDate(d.getDate() + 2)
    d.setHours(h, 0, 0, 0)
    return d.toISOString()
  }
  const day = () => {
    const d = new Date()
    d.setDate(d.getDate() + 2)
    return d
  }
  const pickDay = async () => {
    const d = day()
    if (d.getMonth() !== new Date().getMonth()) await userEvent.click(screen.getByRole("button", { name: "Next month" }))
    await userEvent.click(screen.getByRole("button", { name: String(d.getDate()), exact: true }))
  }
  const slots = (rows: { slot_start: string }[] | null, error: unknown = null) => {
    const sb = fakeSupabase({ rpc: { available_slots: { data: rows, error } } })
    mockBrowser.mockReturnValue(sb)
    return sb
  }

  it("asks for a date first and disables past days and the previous-month button", () => {
    slots([])
    render(<Schedule consultant={consultant()} />)
    expect(screen.getByText("Select a date to see available times.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()
  })
  it("loads the chosen day's slots, lets you pick one and hold it", async () => {
    slots([{ slot_start: slotIso(10) }, { slot_start: slotIso(14) }])
    mockHold.mockResolvedValue({ bookingId: "bk1" })
    render(<Schedule consultant={consultant()} />)
    await pickDay()
    const picks = await screen.findAllByRole("button", { name: /^\d\d:\d\d [AP]M$/ })
    expect(picks).toHaveLength(2)
    await userEvent.click(picks[1]!)
    expect(picks[1]).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/consultants/meera/review?booking=bk1"))
    expect(mockHold).toHaveBeenCalledWith({ consultantId: "c-uuid", startsAt: expect.any(String) })
  })
  it("says so when a day has no slots", async () => {
    slots([])
    render(<Schedule consultant={consultant()} />)
    await pickDay()
    expect(await screen.findByText(/No slots available on this day/)).toBeInTheDocument()
  })
  it("reports a failure to load slots", async () => {
    slots(null, { message: "x" })
    render(<Schedule consultant={consultant()} />)
    await pickDay()
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load available times.")
  })
  it("a slot that was taken shows the reason and refreshes the list", async () => {
    const sb = slots([{ slot_start: slotIso(10) }])
    sb.rpc.mockReturnValueOnce(query({ data: [{ slot_start: slotIso(10) }] }) as never).mockReturnValue(query({ data: [] }) as never)
    mockHold.mockResolvedValue({ error: "Sorry, that slot was just booked. Please pick another time." })
    render(<Schedule consultant={consultant()} />)
    await pickDay()
    await userEvent.click((await screen.findAllByRole("button", { name: /^\d\d:\d\d [AP]M$/ }))[0]!)
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByText(/just booked/)).toBeInTheDocument()
    await waitFor(() => expect(sb.rpc.mock.calls.length).toBeGreaterThan(1))
    // the refreshed list no longer offers the slot, so the choice is dropped
    expect(screen.queryByRole("button", { name: /^\d\d:\d\d [AP]M$/ })).toBeNull()
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()
  })
  it("falls back to a generic message when the hold fails without one", async () => {
    slots([{ slot_start: slotIso(10) }])
    mockHold.mockResolvedValue({})
    render(<Schedule consultant={consultant()} />)
    await pickDay()
    await userEvent.click((await screen.findAllByRole("button", { name: /^\d\d:\d\d [AP]M$/ }))[0]!)
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByText("Couldn't hold that slot.")).toBeInTheDocument()
  })
  it("moves between months", async () => {
    slots([])
    render(<Schedule consultant={consultant()} />)
    await userEvent.click(screen.getByRole("button", { name: "Next month" }))
    expect(screen.getByRole("button", { name: "Previous month" })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }))
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled()
  })
  it("refreshes the slots when someone else books (realtime)", async () => {
    const sb = slots([{ slot_start: slotIso(10) }])
    let fire: () => void = () => undefined
    sb.channel.mockImplementation((() => {
      const ch = { on: jest.fn((_e: string, _f: unknown, cb: () => void) => ((fire = cb), ch)), subscribe: jest.fn(() => ch) }
      return ch
    }) as never)
    render(<Schedule consultant={consultant()} />)
    await pickDay()
    await screen.findAllByRole("button", { name: /^\d\d:\d\d [AP]M$/ })
    await waitFor(() => expect(sb.channel).toHaveBeenCalled())
    await act(async () => undefined)
    const before = sb.rpc.mock.calls.length
    act(() => fire())
    await waitFor(() => expect(sb.rpc.mock.calls.length).toBeGreaterThan(before))
  })
})

describe("AppointmentReview", () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockQuote.mockResolvedValue({ quote: { basePaise: 150000, discountPaise: 0, totalPaise: 150000 } })
  })
  afterEach(() => jest.useRealTimers())
  const booking = (over: Partial<BookingView> = {}): BookingView => ({
    id: "b1", consultant_id: "c", status: "pending_payment", starts_at: "2026-05-01T10:00:00Z", ends_at: "2026-05-01T10:45:00Z",
    hold_expires_at: new Date(Date.now() + 125_000).toISOString(), meet_url: null, fee_paise: 150000,
    property: { title: "Villa", location: "Mohali", type: "industrial", image: "/p.jpg" }, ...over,
  })

  it("shows the session, the property and a live countdown", async () => {
    render(<AppointmentReview consultant={consultant()} booking={booking()} />)
    expect(screen.getByText("Fri, 1 May 2026")).toBeInTheDocument()
    expect(screen.getByText("3:30 PM – 4:15 PM")).toBeInTheDocument()
    expect(screen.getByText("Industrial")).toBeInTheDocument()
    expect(screen.getByText(/Slot held for you for 02:0[45]/)).toBeInTheDocument()
    act(() => void jest.advanceTimersByTime(10_000))
    expect(screen.getByText(/Slot held for you for 01:5/)).toBeInTheDocument()
  })
  it("an expired hold says so, links back to the schedule and blocks payment", async () => {
    render(<AppointmentReview consultant={consultant()} booking={booking({ hold_expires_at: new Date(Date.now() - 1000).toISOString() })} />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Your slot hold expired.")
    expect(screen.getByRole("link", { name: "Choose a time again" })).toHaveAttribute("href", "/consultants/meera/schedule")
    expect(screen.getByRole("button", { name: /Pay/ })).toBeDisabled()
  })
  it("works with no hold time and no property", () => {
    render(<AppointmentReview consultant={consultant({ categories: ["Industrial"] })} booking={booking({ hold_expires_at: null, property: null })} />)
    expect(screen.getByText(/Slot held for you for --:--/)).toBeInTheDocument()
    expect(screen.queryByText("Villa")).toBeNull()
  })
})
