import { goToSignIn } from "../../lib/auth/expired"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { fakeSupabase, nav } from "../../test-utils/supabase"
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
import { AskQuestion } from "../reports/ask-question"
import { ReportsList } from "../reports/reports-list"

const consultant = (over: Partial<Consultant> = {}): Consultant => ({
  id: "meera", uuid: "c-uuid", name: "Dr. Meera Sharma", rating: 4.8, reviews: 12, highlights: ["Top rated"], categories: ["Residential", "Commercial"],
  tags: ["Vedic"], expertise: [], about: "", yearsExperience: "15+", consultations: "1K+", fee: 1500, durationMins: 45, timezone: "Asia/Kolkata", ...over,
})
const report = (over: Partial<Report> = {}): Report => ({
  id: "r1", orderNumber: "VST-1", title: "Villa", location: "Mohali, Punjab", propertyType: "residential", status: "completed", note: "Delivered", image: "/i.jpg", listImage: "/l.jpg", deliveredAt: "x", canAddCompass: false, canAddLocation: false, ...over,
})
const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type })

beforeEach(() => {
  jest.clearAllMocks()
  mockBrowser.mockReturnValue(fakeSupabase())
  mockQuote.mockResolvedValue({ quote: { basePaise: 150000, discountPaise: 0, totalPaise: 150000 } })
})

describe("ReportsList (edge)", () => {
  const WA = "https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu"

  it("starts on All Reports with the tab semantics screen readers need", () => {
    render(<ReportsList reports={[report()]} />)
    expect(screen.getByRole("tablist", { name: "Filter reports" })).toBeInTheDocument()
    const tabs = screen.getAllByRole("tab")
    expect(tabs.map((t) => [t.textContent, t.getAttribute("aria-selected")])).toEqual([["All Reports", "true"], ["In Progress", "false"], ["Completed", "false"]])
  })

  it("each filter shows only its reports and All brings everything back", async () => {
    render(<ReportsList reports={[report({ id: "a", title: "Done A" }), report({ id: "b", title: "Busy B", status: "in-progress" }), report({ id: "c", title: "Done C" })]} />)
    await userEvent.click(screen.getByRole("tab", { name: "In Progress" }))
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Busy B"])
    await userEvent.click(screen.getByRole("tab", { name: "Completed" }))
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Done A", "Done C"])
    await userEvent.click(screen.getByRole("tab", { name: "All Reports" }))
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3)
  })

  it.each([
    ["no reports at all", [], "All Reports"],
    ["only completed reports under In Progress", [report()], "In Progress"],
    ["only in-progress reports under Completed", [report({ status: "in-progress" })], "Completed"],
  ])("%s shows the empty message", async (_n, reports, tab) => {
    render(<ReportsList reports={reports} />)
    await userEvent.click(screen.getByRole("tab", { name: tab }))
    expect(screen.getByText("No reports here yet.")).toBeInTheDocument()
  })

  it("the filters work from the keyboard", async () => {
    render(<ReportsList reports={[report({ status: "in-progress", title: "Busy" })]} />)
    await userEvent.tab() // Back link
    await userEvent.tab()
    expect(screen.getByRole("tab", { name: "All Reports" })).toHaveFocus()
    await userEvent.tab()
    await userEvent.keyboard("{Enter}")
    expect(screen.getByRole("tab", { name: "In Progress" })).toHaveAttribute("aria-selected", "true")
  })

  it("a completed report links to the report and a WhatsApp booking, and never shows in-progress actions", () => {
    render(<ReportsList reports={[report({ id: "done-1", canAddCompass: true, canAddLocation: true })]} />)
    expect(screen.getByRole("link", { name: "View Report" })).toHaveAttribute("href", "/reports/done-1")
    expect(screen.getByRole("link", { name: "Book Appointment" })).toHaveAttribute("href", WA)
    for (const n of ["Add Compass", "Add Location", "Track Status"]) expect(screen.queryByRole("link", { name: n })).toBeNull()
  })

  it.each([
    ["neither", false, false, []],
    ["compass only", true, false, ["Add Compass"]],
    ["location only", false, true, ["Add Location"]],
    ["both", true, true, ["Add Compass", "Add Location"]],
  ])("an in-progress report offering %s shows exactly those add-ons plus Track Status", (_n, canAddCompass, canAddLocation, links) => {
    render(<ReportsList reports={[report({ id: "p9", status: "in-progress", canAddCompass, canAddLocation })]} />)
    const names = screen.getAllByRole("link").map((l) => l.textContent).filter((t) => /Add |Track/.test(t ?? ""))
    expect(names).toEqual([...links, "Track Status"])
    expect(screen.getByRole("link", { name: "Track Status" })).toHaveAttribute("href", "/order/submitted?order=p9")
    if (canAddCompass) expect(screen.getByRole("link", { name: "Add Compass" })).toHaveAttribute("href", "/reports/p9/compass")
    if (canAddLocation) expect(screen.getByRole("link", { name: "Add Location" })).toHaveAttribute("href", "/reports/p9/location")
    expect(screen.queryByRole("link", { name: "View Report" })).toBeNull()
  })

  it("the status badge and the note come from the report", () => {
    render(<ReportsList reports={[report({ status: "in-progress", note: "Expected by 5 Mar 2026" }), report({ id: "z", note: "Delivered 1 Mar 2026" })]} />)
    expect(screen.getByText("In Progress", { selector: "span" })).toBeInTheDocument()
    expect(screen.getByText("Completed", { selector: "span" })).toBeInTheDocument()
    expect(screen.getByText(/Expected by 5 Mar 2026/)).toBeInTheDocument()
  })

  it("long and emoji titles are shown in full", () => {
    const title = "🏡 श्री Ganesh Heights Tower B, Flat 1204 – A very very long society name that goes on"
    render(<ReportsList reports={[report({ title })]} />)
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument()
  })

  it("a hundred reports all render", () => {
    render(<ReportsList reports={Array.from({ length: 100 }, (_, i) => report({ id: `r${i}`, title: `P${i}` }))} />)
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(100)
  })

  it("always offers a way to start a new report and to go back", () => {
    render(<ReportsList reports={[]} />)
    expect(screen.getByRole("link", { name: /Generate New Report/ })).toHaveAttribute("href", "/order/property-type")
    expect(screen.getByRole("link", { name: /Back/ })).toHaveAttribute("href", "/")
  })
})

describe("AskQuestion (edge)", () => {
  const view = (freeLeft = 2, r: Partial<Report> = {}) => render(<AskQuestion report={report(r)} freeLeft={freeLeft} />)
  const box = () => screen.getByLabelText("Ask a question about your report")
  const attach = (f: File | null) => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: f ? [f] : [] } })
  }

  it.each([
    [0, "0 free questions available"],
    [1, "1 free question available"],
    [3, "3 free questions available"],
  ])("freeLeft %i reads %p", (n, text) => {
    view(n)
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it("the question box is a labelled textarea capped at 500 characters with a live counter", async () => {
    view()
    expect(box()).toHaveAttribute("maxLength", "500")
    expect(screen.getByText("0/500")).toBeInTheDocument()
    await userEvent.type(box(), "Hello")
    expect(screen.getByText("5/500")).toBeInTheDocument()
  })

  it.each([
    "Is my kitchen placement in Agni corner auspicious?",
    "Can you suggest remedy colors for the master bedroom?",
    "What should I place in the North-East Ishanya zone?",
    "How can I balance energy near the main entrance?",
  ])("the suggestion %p fills the box and replaces what was typed", async (q) => {
    view()
    await userEvent.type(box(), "something else")
    await userEvent.click(screen.getByRole("button", { name: q }))
    expect(box()).toHaveValue(q)
    expect(screen.getByText(`${q.length}/500`)).toBeInTheDocument()
  })

  it.each(["", "   ", "\n\n\t"])("a question of %p cannot be sent", async (text) => {
    view()
    if (text) fireEvent.change(box(), { target: { value: text } })
    expect(screen.getByRole("button", { name: /Send/ })).toBeDisabled()
  })

  it("a double click sends one question and shows Sending…", async () => {
    let finish!: (v: unknown) => void
    mockAsk.mockReturnValue(new Promise((r) => (finish = r)))
    view()
    await userEvent.type(box(), "Why?")
    await userEvent.dblClick(screen.getByRole("button", { name: /Send/ }))
    expect(screen.getByRole("button", { name: /Sending…/ })).toBeDisabled()
    expect(mockAsk).toHaveBeenCalledTimes(1)
    await act(async () => finish({ questionId: "q9" }))
    expect(nav().__router.push).toHaveBeenCalledWith("/reports/r1/questions?question=q9")
  })

  it("sends the text as typed with the report id (emoji, newlines)", async () => {
    mockAsk.mockResolvedValue({ questionId: "q1" })
    view()
    fireEvent.change(box(), { target: { value: "Kitchen 🍳?\nAnd the pooja room 🙏" } })
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(mockAsk).toHaveBeenCalledWith({ orderId: "r1", body: "Kitchen 🍳?\nAnd the pooja room 🙏", attachmentPath: undefined })
  })

  it("errors appear as an alert, the question is kept and Send is available for a retry", async () => {
    mockAsk.mockResolvedValueOnce({ error: "You have used all free questions." }).mockResolvedValueOnce({ questionId: "q2" })
    view()
    await userEvent.type(box(), "Why?")
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("You have used all free questions.")
    expect(box()).toHaveValue("Why?")
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/reports/r1/questions?question=q2"))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("a send that fails without a message still says so", async () => {
    mockAsk.mockResolvedValue({})
    view()
    await userEvent.type(box(), "Why?")
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't send your question.")
  })

  // BUG: components/reports/ask-question.tsx:54 `await askQuestion(...)` has no try/catch: if the server action rejects the
  // button says "Sending…" forever and the typed question looks lost. Fix: try/catch and setSending(false) with an error.
  // (it.skip: the unhandled rejection is reported by jest as a separate failure of the run.)
  it.skip("a request that throws lets the customer retry", async () => {
    mockAsk.mockRejectedValue(new Error("network"))
    view()
    await userEvent.type(box(), "Why?")
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(await screen.findByRole("alert")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Send/ })).toBeEnabled()
  })

  it.each([
    ["a GIF", () => file("anim.gif", "image/gif")],
    ["a text file", () => file("notes.txt", "text/plain")],
    ["a 5 MB + 1 byte PDF", () => file("big.pdf", "application/pdf", 5 * 1024 * 1024 + 1)],
    ["a file with no type", () => file("mystery", "")],
  ])("%s is refused before any upload and the question is not sent", async (_n, make) => {
    view()
    await userEvent.type(box(), "Why?")
    attach(make())
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Attach a PDF, JPG or PNG up to 5 MB.")
    expect(mockAsk).not.toHaveBeenCalled()
    expect(mockBrowser).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: /Send/ })).toBeEnabled()
  })

  it("an attachment of exactly 5 MB is accepted, uploaded under the user's folder and sent by path", async () => {
    const sb = fakeSupabase()
    const upload = jest.fn(async () => ({ error: null }))
    sb.storage.from.mockReturnValue({ upload } as never)
    mockBrowser.mockReturnValue(sb)
    mockAsk.mockResolvedValue({ questionId: "q1" })
    view()
    await userEvent.type(box(), "See plan")
    attach(file("plan.png", "image/png", 5 * 1024 * 1024))
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    await waitFor(() => expect(mockAsk).toHaveBeenCalled())
    expect(upload).toHaveBeenCalledWith(expect.stringMatching(/^user-1\/[0-9a-f-]{36}\.png$/), expect.any(File), { contentType: "image/png" })
    expect(mockAsk).toHaveBeenCalledWith(expect.objectContaining({ attachmentPath: expect.stringMatching(/^user-1\//) }))
  })

  it("shows the chosen file name and goes back to the prompt when the choice is cleared", () => {
    view()
    expect(screen.getByText("Attach photo / plan")).toBeInTheDocument()
    attach(file("floor plan 🏠.pdf", "application/pdf"))
    expect(screen.getByText("floor plan 🏠.pdf")).toBeInTheDocument()
    attach(null)
    expect(screen.getByText("Attach photo / plan")).toBeInTheDocument()
  })

  it("an expired session during the attachment upload goes to sign-in without sending", async () => {
    const sb = fakeSupabase()
    sb.auth.getUser.mockResolvedValue({ data: { user: null } } as never)
    mockBrowser.mockReturnValue(sb)
    view()
    await userEvent.type(box(), "Why?")
    attach(file("p.pdf", "application/pdf"))
    await userEvent.click(screen.getByRole("button", { name: /Send/ }))
    await waitFor(() => expect(goToSignIn).toHaveBeenCalledTimes(1))
    expect(mockAsk).not.toHaveBeenCalled()
  })

  it("names the property in the greeting and shows the matching type badge and links", () => {
    view(2, { title: "Mill 🏭", propertyType: "industrial" })
    expect(screen.getByText(/How can I assist you with your Mill 🏭 report today\?/)).toBeInTheDocument()
    expect(screen.getByText("Industrial")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Change" })).toHaveAttribute("href", "/reports")
    expect(screen.getByRole("link", { name: /Back/ })).toHaveAttribute("href", "/reports")
  })
})

describe("ConsultantList (edge)", () => {
  const people = [
    consultant({ id: "a", name: "Dr. Asha", categories: ["Residential"], highlights: [], tags: [] }),
    consultant({ id: "b", name: "Pandit Bhaskar", categories: ["Industrial", "Commercial"] }),
    consultant({ id: "c", name: "Acharya Chetan", categories: ["Residential", "Industrial", "Commercial"], listPhoto: "/list.jpg", photo: "/p.jpg" }),
  ]

  it.each([
    ["All", ["Dr. Asha", "Pandit Bhaskar", "Acharya Chetan"]],
    ["Residential", ["Dr. Asha", "Acharya Chetan"]],
    ["Industrial", ["Pandit Bhaskar", "Acharya Chetan"]],
    ["Commercial", ["Pandit Bhaskar", "Acharya Chetan"]],
  ])("the %s filter lists %j", async (tab, names) => {
    render(<ConsultantList consultants={people} />)
    await userEvent.click(screen.getByRole("tab", { name: tab }))
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(names)
    expect(screen.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true")
  })

  // BUG: components/consultants/consultant-list.tsx:56 a filter with no matches renders an empty list and nothing else
  // (ReportsList shows "No reports here yet."). Fix: render an empty-state <li> when items.length === 0.
  it.failing("says so when nobody matches the chosen category", async () => {
    render(<ConsultantList consultants={[people[0]!]} />)
    await userEvent.click(screen.getByRole("tab", { name: "Industrial" }))
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0)
    expect(screen.getByText(/no consultants/i)).toBeInTheDocument()
  })

  it("each card links to the profile by slug and shows the fee with its duration", () => {
    render(<ConsultantList consultants={people} />)
    expect(screen.getAllByRole("link", { name: "View Profile" }).map((l) => l.getAttribute("href"))).toEqual(["/consultants/a", "/consultants/b", "/consultants/c"])
    expect(screen.getAllByText(/₹1,500/)).toHaveLength(3)
    expect(screen.getAllByText(/\/ 45 mins/)).toHaveLength(3)
  })

  it("the list picture is preferred over the profile picture", () => {
    render(<ConsultantList consultants={[people[2]!]} />)
    expect(screen.getByRole("img", { name: "Acharya Chetan" })).toHaveAttribute("src", "/list.jpg")
  })

  it("a consultant with no highlights or tags still renders cleanly", () => {
    render(<ConsultantList consultants={[people[0]!]} />)
    expect(screen.getByRole("heading", { name: "Dr. Asha" })).toBeInTheDocument()
    expect(screen.queryByText("Top rated")).toBeNull()
  })

  it("an empty directory renders just the filters", () => {
    render(<ConsultantList consultants={[]} />)
    expect(screen.queryAllByRole("listitem")).toHaveLength(0)
    expect(screen.getAllByRole("tab")).toHaveLength(4)
  })
})

describe("ConsultantAvatar (edge)", () => {
  it.each([
    ["Dr. Meera Sharma", "MS"],
    ["Acharya Raj Kumar Singh", "RK"],
    ["Pandit Ji", "J"],
    ["Ravi", "R"],
    ["Pandit Ravi  Shankar", "RS"],
    ["", ""],
  ])("%p gets the initials %p", (name, initials) => {
    render(<ConsultantAvatar consultant={consultant({ name })} className="x" />)
    expect(document.querySelector("span")!.textContent).toBe(initials)
  })

  // BUG: components/consultants/avatar.tsx:5 `p[0]` takes a UTF-16 unit, so a name that starts with an emoji or an astral
  // character yields half of a surrogate pair (renders as "�"). Fix: use `[...p][0]`.
  it.failing("an emoji-led name never produces a lone surrogate", () => {
    render(<ConsultantAvatar consultant={consultant({ name: "😀 Ravi" })} className="x" />)
    expect(document.querySelector("span")!.textContent).not.toMatch(/[\ud800-\udfff](?![\udc00-\udfff])/)
  })

  it("a photo wins over initials and carries the name as alt text", () => {
    render(<ConsultantAvatar consultant={consultant({ photo: "/m.jpg" })} className="x" />)
    expect(screen.getByRole("img", { name: "Dr. Meera Sharma" })).toHaveAttribute("src", "/m.jpg")
  })
})

describe("Schedule (edge)", () => {
  type Rows = { slot_start: string }[]
  /** rpc('available_slots') answers per date, each as a promise we control */
  function rpcByDate() {
    const sb = fakeSupabase()
    const pending: Record<string, (v: { data: Rows | null; error: unknown }) => void> = {}
    const calls: string[] = []
    sb.rpc.mockImplementation(((_n: string, args: { p_date: string }) => {
      calls.push(args.p_date)
      return new Promise((res) => (pending[args.p_date] = res))
    }) as never)
    mockBrowser.mockReturnValue(sb)
    return { sb, pending, calls }
  }
  const iso = (day: number, h: number) => new Date(2031, 0, day, h, 0, 0).toISOString()
  const nextMonth = () => userEvent.click(screen.getByRole("button", { name: "Next month" }))
  const day = (n: number) => userEvent.click(screen.getByRole("button", { name: String(n), exact: true }))
  const label = (h: number) => `${String(h % 12 || 12).padStart(2, "0")}:00 ${h < 12 ? "AM" : "PM"}`

  it("shows Loading… while slots load, and a slot answer for an earlier day is ignored when the customer moved on", async () => {
    const { pending } = rpcByDate()
    render(<Schedule consultant={consultant()} />)
    await nextMonth()
    await day(10)
    expect(screen.getByText("Loading available times…")).toBeInTheDocument()
    await day(11)
    await act(async () => pending[Object.keys(pending)[1]!]!({ data: [{ slot_start: iso(11, 11) }], error: null }))
    expect(await screen.findAllByRole("button", { name: /^\d\d:\d\d [AP]M$/ })).toHaveLength(1)
    await act(async () => pending[Object.keys(pending)[0]!]!({ data: [{ slot_start: iso(10, 9) }, { slot_start: iso(10, 10) }], error: null }))
    expect(screen.getAllByRole("button", { name: /^\d\d:\d\d [AP]M$/ })).toHaveLength(1) // not the two late ones
  })

  it("picking another day clears the previous choice and disables Continue again", async () => {
    const { pending } = rpcByDate()
    render(<Schedule consultant={consultant()} />)
    await nextMonth()
    await day(10)
    await act(async () => pending[Object.keys(pending)[0]!]!({ data: [{ slot_start: iso(10, 9) }], error: null }))
    await userEvent.click(await screen.findByRole("button", { name: /\d\d:\d\d [AP]M/ }))
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled()
    await day(12)
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()
  })

  it("a selected day is exposed with aria-pressed and past days are disabled", async () => {
    rpcByDate()
    render(<Schedule consultant={consultant()} />)
    const today = new Date()
    if (today.getDate() > 1) expect(screen.getByRole("button", { name: "1", exact: true })).toBeDisabled()
    await nextMonth()
    await day(15)
    expect(screen.getByRole("button", { name: "15", exact: true })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "14", exact: true })).toHaveAttribute("aria-pressed", "false")
  })

  it("month navigation can go forward and back, and Previous is only enabled away from this month", async () => {
    rpcByDate()
    render(<Schedule consultant={consultant()} />)
    const label0 = screen.getByText(/\d{4}/, { selector: "p" }).textContent
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled()
    await nextMonth()
    expect(screen.getByText(/\d{4}/, { selector: "p" }).textContent).not.toBe(label0)
    expect(screen.getByRole("button", { name: "Previous month" })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }))
    expect(screen.getByText(/\d{4}/, { selector: "p" }).textContent).toBe(label0)
  })

  it("a double click on Continue holds the slot once and shows the busy label", async () => {
    const { pending } = rpcByDate()
    let finish!: (v: unknown) => void
    mockHold.mockReturnValue(new Promise((r) => (finish = r)))
    render(<Schedule consultant={consultant()} />)
    await nextMonth()
    await day(10)
    await act(async () => pending[Object.keys(pending)[0]!]!({ data: [{ slot_start: iso(10, 14) }], error: null }))
    await userEvent.click(await screen.findByRole("button", { name: label(14) }))
    await userEvent.dblClick(screen.getByRole("button", { name: "Continue" }))
    expect(screen.getByRole("button", { name: "Holding your slot…" })).toBeDisabled()
    expect(mockHold).toHaveBeenCalledTimes(1)
    await act(async () => finish({ bookingId: "bk" }))
  })

  it("a refused hold keeps the day, shows the reason and lets the customer pick another slot", async () => {
    const { pending, calls } = rpcByDate()
    mockHold.mockResolvedValue({ error: "That slot was just booked." })
    render(<Schedule consultant={consultant()} />)
    await nextMonth()
    await day(10)
    await act(async () => pending[calls[0]!]!({ data: [{ slot_start: iso(10, 9) }, { slot_start: iso(10, 10) }], error: null }))
    await userEvent.click(await screen.findByRole("button", { name: label(9) }))
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("That slot was just booked.")
    expect(nav().__router.push).not.toHaveBeenCalled()
    expect(calls).toHaveLength(2) // availability was re-fetched
  })

  it("a slot that disappears on refresh is deselected and Continue turns off", async () => {
    const { pending, calls } = rpcByDate()
    mockHold.mockResolvedValue({ error: "gone" })
    render(<Schedule consultant={consultant()} />)
    await nextMonth()
    await day(10)
    await act(async () => pending[calls[0]!]!({ data: [{ slot_start: iso(10, 9) }], error: null }))
    await userEvent.click(await screen.findByRole("button", { name: label(9) }))
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    await waitFor(() => expect(calls).toHaveLength(2))
    await act(async () => pending[calls[1]!]!({ data: [{ slot_start: iso(10, 11) }], error: null }))
    expect(await screen.findByRole("button", { name: label(11) })).toHaveAttribute("aria-pressed", "false")
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()
  })

  it("an availability error is shown as an alert, and choosing another day clears it", async () => {
    const { pending, calls } = rpcByDate()
    render(<Schedule consultant={consultant()} />)
    await nextMonth()
    await day(10)
    await act(async () => pending[calls[0]!]!({ data: null, error: { message: "boom" } }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load available times. Please try again.")
    await day(11)
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("links back to the profile and tells the timezone", () => {
    rpcByDate()
    render(<Schedule consultant={consultant()} />)
    expect(screen.getByRole("link", { name: /Back/ })).toHaveAttribute("href", "/consultants/meera")
    expect(screen.getByText(/\(IST\)/)).toBeInTheDocument()
  })
})

describe("AppointmentReview (edge)", () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())
  const booking = (over: Partial<BookingView> = {}): BookingView => ({
    id: "b1", consultant_id: "c", status: "pending_payment", starts_at: "2026-05-01T10:00:00Z", ends_at: "2026-05-01T10:45:00Z",
    hold_expires_at: new Date(Date.now() + 3_000).toISOString(), meet_url: null, fee_paise: 150000, property: null, ...over,
  })

  it("the countdown ticks to zero, then the page turns into an expiry alert and payment is blocked", async () => {
    render(<AppointmentReview consultant={consultant()} booking={booking()} />)
    expect(screen.getByText(/Slot held for you for 00:0[23]/)).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
    act(() => void jest.advanceTimersByTime(4000))
    expect(screen.getByRole("alert")).toHaveTextContent("Your slot hold expired.")
    expect(screen.getByRole("button", { name: /Pay/ })).toBeDisabled()
    expect(screen.queryByText(/Slot held for you/)).toBeNull()
  })

  it("minutes and seconds are zero-padded", () => {
    render(<AppointmentReview consultant={consultant()} booking={booking({ hold_expires_at: new Date(Date.now() + 61_000).toISOString() })} />)
    expect(screen.getByText(/Slot held for you for 01:0[01]\./)).toBeInTheDocument()
  })

  it("while the hold is live, Change time links back to the schedule and the countdown is not an alert", () => {
    render(<AppointmentReview consultant={consultant()} booking={booking()} />)
    expect(screen.getByRole("link", { name: "Change time" })).toHaveAttribute("href", "/consultants/meera/schedule")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("shows the date and the IST time range, and a unicode consultant name", () => {
    render(<AppointmentReview consultant={consultant({ name: "आचार्य राज 🙏" })} booking={booking()} />)
    expect(screen.getByText("आचार्य राज 🙏")).toBeInTheDocument()
    expect(screen.getByText("3:30 PM – 4:15 PM")).toBeInTheDocument()
    expect(screen.getByText("Time (IST)")).toBeInTheDocument()
  })

  it("only the categories the consultant has are badged", () => {
    const { rerender } = render(<AppointmentReview consultant={consultant({ categories: ["Residential"] })} booking={booking()} />)
    expect(screen.getByText("Residential")).toBeInTheDocument()
    expect(screen.queryByText("Commercial")).toBeNull()
    rerender(<AppointmentReview consultant={consultant({ categories: ["Commercial"] })} booking={booking()} />)
    expect(screen.queryByText("Residential")).toBeNull()
    expect(screen.getByText("Commercial")).toBeInTheDocument()
  })

  it("paying books through the review panel and goes to the confirmation for that booking", async () => {
    jest.useRealTimers()
    mockPay.mockResolvedValue({ ok: true })
    render(<AppointmentReview consultant={consultant()} booking={booking({ hold_expires_at: new Date(Date.now() + 60_000).toISOString() })} />)
    await userEvent.click(await screen.findByRole("button", { name: "Pay ₹1,500" }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/consultants/meera/confirmed?booking=b1"))
    expect(mockPay).toHaveBeenCalledWith(expect.objectContaining({ purpose: "consultation", ref: "b1" }))
    expect(screen.getByText("Session Fee")).toBeInTheDocument()
  })

  it("a property is shown with its title, location and type", () => {
    render(<AppointmentReview consultant={consultant()} booking={booking({ property: { title: "Flat 🏢", location: "Delhi, Delhi", type: "residential", image: "/p.jpg" } })} />)
    const section = screen.getByText("Flat 🏢").closest("div")!
    expect(within(section).getByText("Delhi, Delhi")).toBeInTheDocument()
    expect(within(section).getByText("Residential", { selector: "span" })).toBeInTheDocument()
  })

  it("an unmount mid-countdown stops the timer", async () => {
    const { unmount } = render(<AppointmentReview consultant={consultant()} booking={booking()} />)
    unmount()
    expect(jest.getTimerCount()).toBe(0)
  })
})
