import { goToSignIn } from "../../lib/auth/expired"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { fakeSupabase, nav } from "../../test-utils/supabase"

const mockBrowser = jest.fn()
const mockSave = jest.fn()
const mockName = jest.fn()
const mockLocation = jest.fn()
jest.mock("../../lib/auth/expired", () => ({ goToSignIn: jest.fn() }))
jest.mock("../../lib/supabase/client", () => ({ createClient: (...a: unknown[]) => mockBrowser(...a) }))
jest.mock("../../app/order/actions", () => ({
  saveOrderDetails: (...a: unknown[]) => mockSave(...a),
  saveCustomerName: (...a: unknown[]) => mockName(...a),
  saveLocation: (...a: unknown[]) => mockLocation(...a),
}))
jest.mock("../site-header", () => ({ SiteHeader: () => <header>site header</header> }))
jest.mock("../payments/payment-panel", () => ({
  PaymentPanel: (p: { disabled?: boolean; refId: string | null; onPaid: () => void }) => (
    <button disabled={p.disabled} onClick={p.onPaid}>{`pay ${p.refId}`}</button>
  ),
}))

import { AddCompass } from "../order/add-compass"
import { AddLocation } from "../order/add-location"
import { FloorPlanStep } from "../order/floor-plan"
import { OrderProvider, useOrder } from "../order/order-context"
import { PropertyDetailsStep } from "../order/property-details"
import { PropertyTypeStep } from "../order/property-type"
import { ReviewStep } from "../order/review"
import { Stepper } from "../order/stepper"
import { SubmittedCard, type SubmittedOrder } from "../order/submitted"
import { CITIES } from "../../lib/data"

const png = (name = "plan.png", type = "image/png", size = 10) => new File([new Uint8Array(size)], name, { type })
const user = () => userEvent.setup({ applyAccept: false })
const nextTick = () => act(async () => void (await Promise.resolve()))
/** let the provider finish resuming the draft */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))

const withOrder = (ui: React.ReactNode) => render(<OrderProvider>{ui}</OrderProvider>)

const planRow = (id: string, name = `${id}.png`, created = id) => ({ id, kind: "floor_plan", storage_path: `u/o/${name}`, file_name: name, size_bytes: 1, created_at: created })
const draftRow = (over: Record<string, unknown> = {}) => ({
  id: "ord-1",
  compass_entrance_deg: null, compass_entrance_cardinal: null, compass_center_deg: null, compass_center_cardinal: null,
  compass_last_wall_deg: null, compass_last_wall_cardinal: null,
  properties: { property_type: "residential", name: "Villa", city: "Delhi" },
  order_files: [],
  ...over,
})

let sb: ReturnType<typeof fakeSupabase>
const useDraft = (data: unknown, extra: Record<string, { data?: unknown; error?: unknown }> = {}) => {
  sb = fakeSupabase({ tables: { orders: { data }, order_files: { data: { id: "new-file" } }, ...extra } })
  mockBrowser.mockReturnValue(sb)
  return sb
}

/** A draft that is still loading until `release()` is called. */
function useSlowDraft(data: unknown) {
  sb = fakeSupabase({ tables: { orders: { data }, order_files: { data: { id: "new-file" } } } })
  mockBrowser.mockReturnValue(sb)
  let release!: () => void
  const gate = new Promise<void>((r) => (release = r))
  const real = sb.from.getMockImplementation()!
  const chain = (): unknown => {
    const p: unknown = new Proxy(function () {}, {
      get: (_t, prop) => (prop === "then" ? (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => gate.then(() => ({ data, error: null })).then(res, rej) : () => p),
    })
    return p
  }
  sb.from.mockImplementation(((t: string) => (t === "orders" ? chain() : real(t))) as never)
  return release
}

const fileInputs = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]'))

beforeEach(() => {
  jest.clearAllMocks()
  mockName.mockResolvedValue({})
  mockSave.mockResolvedValue({ orderId: "o1" })
  useDraft(null)
  URL.createObjectURL = jest.fn(() => "blob:x")
  global.fetch = jest.fn() as never
})

describe("PropertyTypeStep (edge)", () => {
  it.each([
    ["Residential", "Home, Apartment, Villa etc."],
    ["Industrial", "Factory, Office, Warehouse etc."],
  ])("%s card is one link to the details step and names its audience (%s)", (title, blurb) => {
    withOrder(<PropertyTypeStep />)
    const link = screen.getByRole("link", { name: new RegExp(title) })
    expect(link).toHaveAttribute("href", "/order/property-details")
    expect(within(link).getByText(blurb)).toBeInTheDocument()
    expect(within(link).getByRole("img", { name: `${title} property` })).toBeInTheDocument()
  })

  it("is operable from the keyboard: Tab reaches the cards and Enter on Industrial records that choice", async () => {
    let seen: ReturnType<typeof useOrder> | undefined
    const Spy = () => ((seen = useOrder()), null)
    withOrder(<><Spy /><PropertyTypeStep /></>)
    const links = screen.getAllByRole("link")
    links.forEach((l) => l.addEventListener("click", (e) => e.preventDefault())) // jsdom cannot navigate
    await userEvent.tab()
    expect(links[0]).toHaveFocus()
    await userEvent.tab()
    expect(links[1]).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    expect(seen!.propertyType).toBe("industrial")
  })

  it("has a single page heading and one subheading per choice", () => {
    withOrder(<PropertyTypeStep />)
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Residential", "Industrial"])
  })
})

describe("PropertyDetailsStep (edge)", () => {
  const fill = async (name = "Villa") => {
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled())
    fireEvent.change(screen.getByLabelText("Property name"), { target: { value: name } })
  }

  it("keeps Continue disabled until the saved draft has loaded", async () => {
    const release = useSlowDraft(null)
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()
    release()
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled())
  })

  // BUG: components/order/property-details.tsx:19 remounts the whole form (key flips loading -> ready), so anything typed
  // while the draft was still loading is thrown away. Fix: seed fields from the draft in an effect only when still pristine.
  it.failing("does not throw away what the customer typed while the draft was loading", async () => {
    const release = useSlowDraft(null)
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    fireEvent.change(screen.getByLabelText("Property name"), { target: { value: "Typed early" } })
    release()
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled())
    expect(screen.getByLabelText("Property name")).toHaveValue("Typed early")
  })

  it.each([
    ["Your name", "customer-name"],
    ["Property name", "property-name"],
  ])("%s is required, capped at 120 characters and has a real label", (label, id) => {
    withOrder(<PropertyDetailsStep initialName="" />)
    const input = screen.getByLabelText(label)
    expect(input).toHaveAttribute("id", id)
    expect(input).toBeRequired()
    expect(input).toHaveAttribute("maxLength", "120")
  })

  it("offers every supported city and starts on Mohali", () => {
    withOrder(<PropertyDetailsStep initialName="" />)
    const options = within(screen.getByLabelText("Select city")).getAllByRole("option")
    expect(options.map((o) => o.textContent)).toEqual(CITIES)
    expect(screen.getByLabelText("Select city")).toHaveValue("Mohali")
  })

  it("resumes a saved draft's city (not the default)", async () => {
    useDraft(draftRow({ properties: { property_type: "industrial", name: "Mill", city: "Mumbai" } }))
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    expect(await screen.findByDisplayValue("Mill")).toBeInTheDocument()
    expect(screen.getByLabelText("Select city")).toHaveValue("Mumbai")
  })

  it("describes the optional maps link for assistive tech and caps its length", () => {
    withOrder(<PropertyDetailsStep initialName="" />)
    const maps = screen.getByLabelText(/Google Maps link/)
    expect(maps).toHaveAttribute("type", "url")
    expect(maps).toHaveAttribute("maxLength", "2048")
    expect(maps).not.toBeRequired()
    expect(maps).toHaveAccessibleDescription(/tap Share and paste the link/)
  })

  it.each([
    ["Villa 🏡 श्री निवास", "Villa 🏡 श्री निवास"],
    ["   padded   ", "padded"],
    ["O'Brien & Sons <b>Mills</b>", "O'Brien & Sons <b>Mills</b>"],
  ])("sends the property name %p as %p", async (typed, sent) => {
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await fill(typed)
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    await waitFor(() => expect(mockSave).toHaveBeenCalled())
    expect(mockSave).toHaveBeenCalledWith({ propertyType: "residential", propertyName: sent, city: "Mohali", mapsUrl: undefined })
  })

  it("sends an unusual customer name untouched to saveCustomerName", async () => {
    withOrder(<PropertyDetailsStep initialName="" />)
    await fill()
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Zoë 李雷 😀" } })
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    await waitFor(() => expect(mockName).toHaveBeenCalledWith("Zoë 李雷 😀"))
  })

  it.each([
    ["   ", undefined],
    ["  https://maps.app.goo.gl/x  ", "https://maps.app.goo.gl/x"],
  ])("a maps link of %p reaches the server as %p", async (typed, sent) => {
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await fill()
    fireEvent.change(screen.getByLabelText(/Google Maps link/), { target: { value: typed } })
    // a url input sanitises whitespace-only values itself, so submit the form directly
    fireEvent.submit(screen.getByRole("button", { name: "Continue" }).closest("form")!)
    await waitFor(() => expect(mockSave).toHaveBeenCalled())
    expect(mockSave.mock.calls[0]![0].mapsUrl).toBe(sent)
  })

  it("a double click saves once and shows the saving state meanwhile", async () => {
    let finish!: (v: unknown) => void
    mockSave.mockReturnValue(new Promise((r) => (finish = r)))
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await fill()
    await userEvent.dblClick(screen.getByRole("button", { name: "Continue" }))
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled()
    expect(mockSave).toHaveBeenCalledTimes(1)
    expect(mockName).toHaveBeenCalledTimes(1)
    await act(async () => finish({ orderId: "o1" }))
  })

  it("after a refusal the button is usable again and the alert goes away on a successful retry", async () => {
    mockSave.mockResolvedValueOnce({ error: "Enter a property name" }).mockResolvedValueOnce({ orderId: "o1" })
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await fill()
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a property name")
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/order/floor-plan"))
    expect(nav().__router.push).toHaveBeenCalledTimes(1)
  })

  it("a name the server refuses never reaches the property save, and the form stays editable", async () => {
    mockName.mockResolvedValue({ error: "Enter your name" })
    withOrder(<PropertyDetailsStep initialName=" " />)
    await fill()
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your name")
    expect(mockSave).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Property name")).toBeEnabled()
  })

  it("a save that returns neither an id nor a message still tells the customer something", async () => {
    mockSave.mockResolvedValue({})
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await fill()
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save your details.")
    expect(nav().__router.push).not.toHaveBeenCalled()
  })

  it("keeps the privacy reassurance visible", () => {
    withOrder(<PropertyDetailsStep initialName="" />)
    expect(screen.getByText(/kept completely private and confidential/)).toBeInTheDocument()
  })
})

describe("FloorPlanStep (edge)", () => {
  it("does not bounce the customer to the details step while the draft is still loading", async () => {
    const release = useSlowDraft(draftRow())
    withOrder(<FloorPlanStep />)
    await nextTick()
    expect(nav().__router.replace).not.toHaveBeenCalled()
    release()
    await screen.findByText("Upload Floor Plan")
    expect(nav().__router.replace).not.toHaveBeenCalled()
  })

  it("Continue stays disabled with no floor plan, whatever the compass says", async () => {
    useDraft(draftRow({ compass_entrance_deg: 1, compass_entrance_cardinal: "N", compass_center_deg: 2, compass_center_cardinal: "N", compass_last_wall_deg: 3, compass_last_wall_cardinal: "N" }))
    withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    expect(screen.getByRole("button", { name: "Continue to Review & Payment" })).toBeDisabled()
  })

  it("lists five plans each with its own named Remove button, and long unicode names intact", async () => {
    const names = ["a.png", "b.pdf", "平面図 🏠 リビング.png", `${"very-long-name-".repeat(10)}.jpg`, "c.jpeg"]
    useDraft(draftRow({ order_files: names.map((n, i) => planRow(`f${i}`, n, `${i}`)) }))
    withOrder(<FloorPlanStep />)
    expect(await screen.findAllByText("Upload Successful")).toHaveLength(5)
    for (const n of names) expect(screen.getByRole("button", { name: `Remove ${n}` })).toBeInTheDocument()
    expect(screen.getByText("平面図 🏠 リビング.png")).toBeInTheDocument()
  })

  it("thumbnails images but shows a document icon for PDFs", async () => {
    useDraft(draftRow({ order_files: [planRow("f1", "a.png", "1"), planRow("f2", "b.PDF", "2")] }))
    const { container } = withOrder(<FloorPlanStep />)
    const items = await screen.findAllByRole("listitem")
    expect(items[0]!.querySelector("img")).toHaveAttribute("src", "https://signed.test/u/o/a.png")
    expect(items[1]!.querySelector("img")).toHaveAttribute("src", "/order/doc.svg")
    expect(container.querySelectorAll("li")).toHaveLength(2)
  })

  it("removing one of three plans leaves the other two, in order", async () => {
    useDraft(draftRow({ order_files: [planRow("f1", "one.png", "1"), planRow("f2", "two.png", "2"), planRow("f3", "three.png", "3")] }), { order_files: { data: null } })
    withOrder(<FloorPlanStep />)
    await user().click(await screen.findByRole("button", { name: "Remove two.png" }))
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove two.png" })).toBeNull())
    expect(screen.getAllByRole("button", { name: /^Remove / }).map((b) => b.getAttribute("aria-label"))).toEqual(["Remove one.png", "Remove three.png"])
  })

  it("removing the last plan returns to the empty upload prompt", async () => {
    useDraft(draftRow({ order_files: [planRow("f1")] }), { order_files: { data: null } })
    withOrder(<FloorPlanStep />)
    await user().click(await screen.findByRole("button", { name: "Remove f1.png" }))
    expect(await screen.findByText("Upload Floor Plan")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continue to Review & Payment" })).toBeDisabled()
  })

  it("a failed remove keeps the plan listed and does not claim it was removed", async () => {
    useDraft(draftRow({ order_files: [planRow("f1")] }))
    withOrder(<FloorPlanStep />)
    const btn = await screen.findByRole("button", { name: "Remove f1.png" })
    sb.from.mockReturnValue({ delete: () => ({ eq: async () => ({ error: { message: "rls" } }) }) } as never)
    await user().click(btn)
    await nextTick()
    expect(screen.getByText("Upload Successful")).toBeInTheDocument()
  })

  it("the file picker only advertises the documented formats", async () => {
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    expect(fileInputs(container)[0]).toHaveAttribute("accept", "application/pdf,image/jpeg,image/png")
    expect(screen.getByText("PDF, JPG or PNG (Max 10 MB)")).toBeInTheDocument()
  })

  it.each([
    ["a text file", () => png("notes.txt", "text/plain"), "Please upload a PDF, JPG or PNG file."],
    ["a GIF", () => png("anim.gif", "image/gif"), "Please upload a PDF, JPG or PNG file."],
    ["an extensionless unknown type", () => png("plan", ""), "Please upload a PDF, JPG or PNG file."],
    ["an empty file", () => png("e.png", "image/png", 0), "That file is empty."],
    ["an 11 MB image", () => png("big.png", "image/png", 11 * 1024 * 1024), "File is larger than 10 MB."],
  ])("rejects %s with a clear alert and never touches storage", async (_n, make, message) => {
    useDraft(draftRow())
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    await settle()
    sb.storage.from.mockClear()
    await user().upload(fileInputs(container)[0]!, make())
    expect(await screen.findByRole("alert")).toHaveTextContent(message)
    expect(sb.storage.from).not.toHaveBeenCalled()
    expect(screen.queryByText("Upload Successful")).toBeNull()
  })

  it("accepts a file of exactly 10 MB", async () => {
    useDraft(draftRow())
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    await user().upload(fileInputs(container)[0]!, png("edge.png", "image/png", 10 * 1024 * 1024))
    expect(await screen.findByText("Upload Successful")).toBeInTheDocument()
  })

  it("an earlier rejection alert disappears once the next upload works", async () => {
    useDraft(draftRow())
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    const u = user()
    await u.upload(fileInputs(container)[0]!, png("x.txt", "text/plain"))
    expect(await screen.findByRole("alert")).toBeInTheDocument()
    await u.upload(fileInputs(container)[0]!, png("ok.pdf", "application/pdf"))
    await screen.findByText("Upload Successful")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("shows Uploading… with the trigger disabled while a file is in flight, and ignores a second pick", async () => {
    useDraft(draftRow())
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    let finish!: (v: unknown) => void
    const upload = jest.fn(() => new Promise((r) => (finish = r)))
    sb.storage.from.mockReturnValue({ upload, remove: jest.fn(async () => ({ error: null })) } as never)
    const input = fileInputs(container)[0]!
    await user().upload(input, png("first.png"))
    expect(await screen.findByRole("button", { name: /Uploading…/ })).toBeDisabled()
    fireEvent.change(input, { target: { files: [png("second.png")] } })
    await nextTick()
    expect(upload).toHaveBeenCalledTimes(1)
    await act(async () => finish({ error: null }))
    expect(await screen.findByText("Upload Successful")).toBeInTheDocument()
    expect(screen.getAllByText("Upload Successful")).toHaveLength(1)
  })

  it("clears the input after each pick so the same file can be chosen again", async () => {
    useDraft(draftRow())
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    const input = fileInputs(container)[0]!
    await user().upload(input, png("same.png"))
    await screen.findByText("Upload Successful")
    expect(input.value).toBe("")
    await user().upload(input, png("same.png"))
    await waitFor(() => expect(screen.getAllByText("Upload Successful")).toHaveLength(2))
  })

  it("explains the 5-plan limit when the server refuses a sixth", async () => {
    useDraft(draftRow({ order_files: ["1", "2", "3", "4", "5"].map((n) => planRow(`f${n}`, `${n}.png`, n)) }))
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findAllByText("Upload Successful")
    sb.from.mockReturnValue({ insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { message: "floor_plan_limit" } }) }) }) } as never)
    await user().upload(fileInputs(container)[0]!, png("sixth.png"))
    expect(await screen.findByRole("alert")).toHaveTextContent("You can upload up to 5 floor plans.")
    expect(screen.getAllByText("Upload Successful")).toHaveLength(5)
  })

  it("a storage outage reads as a retryable failure, not a crash", async () => {
    useDraft(draftRow())
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    sb.storage.from.mockReturnValue({ upload: jest.fn(async () => ({ error: { message: "503" } })), remove: jest.fn() } as never)
    await user().upload(fileInputs(container)[0]!, png("a.png"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Upload failed. Please try again.")
    expect(screen.getByRole("button", { name: /Upload Floor Plan/ })).toBeEnabled()
  })

  it("an expired session during upload sends the customer to sign in", async () => {
    useDraft(draftRow())
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    sb.auth.getUser.mockResolvedValueOnce({ data: { user: null } } as never)
    await user().upload(fileInputs(container)[0]!, png("a.png"))
    await waitFor(() => expect(goToSignIn).toHaveBeenCalledTimes(1))
  })

  describe("compass", () => {
    const open = async (over: Record<string, unknown> = {}) => {
      useDraft(draftRow(over))
      const view = withOrder(<FloorPlanStep />)
      await screen.findByText("Upload Floor Plan")
      await settle()
      return view
    }
    const heading = (body: unknown, ok = true, status = 200) => (global.fetch as jest.Mock).mockResolvedValue({ ok, status, json: async () => body })

    it("starts in photo mode and the toggle reports which mode is pressed", async () => {
      await open()
      expect(screen.getByRole("button", { name: "Upload Photo" })).toHaveAttribute("aria-pressed", "true")
      expect(screen.getByRole("button", { name: "Enter Manually" })).toHaveAttribute("aria-pressed", "false")
      await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
      expect(screen.getByRole("button", { name: "Enter Manually" })).toHaveAttribute("aria-pressed", "true")
      expect(screen.queryByRole("button", { name: /Upload Entrance compass direction/ })).toBeNull()
    })

    it("photo mode: each slot has its own upload button, and the compass step is clearly optional", async () => {
      await open()
      for (const s of ["Entrance", "Center", "Last Wall"]) expect(screen.getByRole("button", { name: `Upload ${s} compass direction` })).toBeEnabled()
      expect(screen.getByRole("heading", { name: "Compass details (optional)" })).toBeInTheDocument()
    })

    it("manual mode: Save directions is disabled until something is typed", async () => {
      await open()
      await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
      const save = screen.getByRole("button", { name: "Save directions" })
      expect(save).toBeDisabled()
      fireEvent.change(screen.getByLabelText(/Entrance direction/), { target: { value: "90" } })
      expect(save).toBeEnabled()
    })

    it("manual mode refuses headings above 360 and keeps the previous valid value", async () => {
      await open()
      await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
      const box = screen.getByLabelText(/Center direction/)
      fireEvent.change(box, { target: { value: "36" } })
      fireEvent.change(box, { target: { value: "361" } })
      expect(box).toHaveValue(36)
    })

    it.each(["-", "+", "e", "E"])("manual mode swallows the %p key so signs and exponents cannot be typed", async (key) => {
      await open()
      await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
      const box = screen.getByLabelText(/Entrance direction/)
      expect(fireEvent.keyDown(box, { key })).toBe(false)
    })

    it.each([
      ["0", "0° N"],
      ["360", "360° N"],
      ["45", "45° NE"],
      ["180", "180° S"],
    ])("manual heading %s is stored as %s", async (typed, shown) => {
      await open()
      await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
      fireEvent.change(screen.getByLabelText(/Entrance direction/), { target: { value: typed } })
      await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
      expect(await screen.findByText(shown)).toBeInTheDocument()
    })

    it("saving several typed directions where one fails keeps the failure on that slot only", async () => {
      await open()
      sb.rpc.mockImplementation(((_n: string, args: { p_slot: string }) => Promise.resolve({ error: args.p_slot === "center" ? { message: "order_locked" } : null })) as never)
      await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
      fireEvent.change(screen.getByLabelText(/Entrance direction/), { target: { value: "90" } })
      fireEvent.change(screen.getByLabelText(/Center direction/), { target: { value: "180" } })
      await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
      expect(await screen.findByText("90° E")).toBeInTheDocument()
      expect(await screen.findByRole("alert")).toHaveTextContent("Failed to save compass reading")
      expect(screen.getByLabelText(/Center direction/)).toHaveValue(180) // the failed value is kept for a retry
      expect(screen.queryByText("180° S")).toBeNull()
    })

    it("a saved direction can be removed again and the slot reopens", async () => {
      await open({ compass_entrance_deg: 10, compass_entrance_cardinal: "N" })
      expect(screen.getByText("10° N")).toBeInTheDocument()
      await userEvent.click(screen.getByRole("button", { name: "Remove Entrance direction" }))
      expect(await screen.findByRole("button", { name: "Upload Entrance compass direction" })).toBeInTheDocument()
    })

    it("shows Reading direction… while the photo is analysed and blocks that slot", async () => {
      const { container } = await open()
      let finish!: (v: unknown) => void
      ;(global.fetch as jest.Mock).mockReturnValue(new Promise((r) => (finish = r)))
      await user().upload(fileInputs(container)[1]!, png("compass.png"))
      const busy = await screen.findByRole("button", { name: /Upload Entrance compass direction/ })
      expect(busy).toBeDisabled()
      expect(busy).toHaveTextContent("Reading direction…")
      await act(async () => finish({ ok: true, status: 200, json: async () => ({ heading_deg: 5, cardinal: "n" }) }))
      expect(await screen.findByText("5° N")).toBeInTheDocument()
    })

    it("an unreachable detection service explains itself inside the slot", async () => {
      const { container } = await open()
      ;(global.fetch as jest.Mock).mockRejectedValue(new Error("offline"))
      await user().upload(fileInputs(container)[2]!, png("c.png"))
      expect(await screen.findByRole("alert")).toHaveTextContent(/currently unreachable/)
    })

    it.each([
      ["a heading above 360", { heading_deg: 361 }],
      ["a negative heading", { heading_deg: -1 }],
      ["a string heading", { heading_deg: "90" }],
      ["no heading", {}],
    ])("an AI reading with %s is not stored", async (_n, body) => {
      const { container } = await open()
      heading(body)
      await user().upload(fileInputs(container)[1]!, png("c.png"))
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not detect compass heading")
      expect(sb.rpc).not.toHaveBeenCalled()
    })

    it("a 401 from the detection API sends the customer to sign in", async () => {
      const { container } = await open()
      heading({}, false, 401)
      await user().upload(fileInputs(container)[1]!, png("c.png"))
      await waitFor(() => expect(goToSignIn).toHaveBeenCalled())
    })

    it("a 500 from the detection API is blamed on the service, not on the photo", async () => {
      const { container } = await open()
      heading({}, false, 500)
      await user().upload(fileInputs(container)[1]!, png("c.png"))
      expect(await screen.findByRole("alert")).toHaveTextContent("Compass analysis service encountered an error")
    })

    it("a compass file that is not an image never leaves the browser", async () => {
      const { container } = await open()
      await user().upload(fileInputs(container)[1]!, png("c.pdf", "application/pdf"))
      expect(await screen.findByRole("alert")).toHaveTextContent("Please upload a JPG or PNG image of your compass.")
      expect(global.fetch).not.toHaveBeenCalled()
    })

    it.each([
      ["Entrance saved", { compass_entrance_deg: 1, compass_entrance_cardinal: "N" }, ["02", "03"]],
      ["Entrance and Center saved", { compass_entrance_deg: 1, compass_entrance_cardinal: "N", compass_center_deg: 2, compass_center_cardinal: "N" }, ["03"]],
      ["nothing saved", {}, ["01", "02", "03"]],
    ])("progress dots with %s still show numbers only for the unfinished steps", async (_n, over, numbers) => {
      await open(over)
      for (const n of ["01", "02", "03"]) {
        if (numbers.includes(n)) expect(screen.getByText(n)).toBeInTheDocument()
        else expect(screen.queryByText(n)).toBeNull()
      }
    })
  })

  it("Continue to Review pushes only once the plan exists", async () => {
    useDraft(draftRow({ order_files: [planRow("f1")] }))
    withOrder(<FloorPlanStep />)
    const next = await screen.findByRole("button", { name: "Continue to Review & Payment" })
    await userEvent.click(next)
    expect(nav().__router.push).toHaveBeenCalledWith("/order/review")
  })
})

describe("ReviewStep (edge)", () => {
  const reading = { compass_entrance_deg: 1, compass_entrance_cardinal: "N", compass_center_deg: 2, compass_center_cardinal: "N", compass_last_wall_deg: 3, compass_last_wall_cardinal: "N" }

  it("while the draft loads there is no nag, no redirect and Pay is disabled (no flash of the wrong state)", async () => {
    const release = useSlowDraft(draftRow({ order_files: [planRow("f1")] }))
    withOrder(<ReviewStep />)
    await nextTick()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(nav().__router.replace).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: /pay/ })).toBeDisabled()
    release()
    await waitFor(() => expect(screen.getByRole("button", { name: /pay/ })).toBeEnabled())
  })

  it.each([
    [0, "0 files uploaded"],
    [1, "1 file uploaded"],
    [2, "2 files uploaded"],
    [5, "5 files uploaded"],
  ])("%i floor plan(s) read as %p", async (n, text) => {
    useDraft(draftRow({ order_files: Array.from({ length: n }, (_, i) => planRow(`f${i}`, `${i}.png`, `${i}`)) }))
    withOrder(<ReviewStep />)
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it.each([
    [0, {}, "0 directions recorded"],
    [1, { compass_center_deg: 5, compass_center_cardinal: "E" }, "1 direction recorded"],
    [2, { compass_center_deg: 5, compass_center_cardinal: "E", compass_last_wall_deg: 1, compass_last_wall_cardinal: "N" }, "2 directions recorded"],
    [3, reading, "3 directions recorded"],
  ])("%i compass direction(s) read as %p", async (_n, over, text) => {
    useDraft(draftRow({ order_files: [planRow("f1")], ...over }))
    withOrder(<ReviewStep />)
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it("a compass reading of 0 degrees still counts as recorded", async () => {
    useDraft(draftRow({ order_files: [planRow("f1")], compass_entrance_deg: 0, compass_entrance_cardinal: "N" }))
    withOrder(<ReviewStep />)
    expect(await screen.findByText("1 direction recorded")).toBeInTheDocument()
  })

  it.each([
    ["industrial", "/photos/office.png", "Industrial"],
    ["residential", "/photos/apartment.jpg", "Residential"],
  ])("a %s draft shows %s and the %s badge", async (type, photo, badge) => {
    useDraft(draftRow({ properties: { property_type: type, name: "P", city: "Delhi" }, order_files: [planRow("f1")] }))
    const { container } = withOrder(<ReviewStep />)
    expect(await screen.findByText(badge)).toBeInTheDocument()
    expect(container.querySelector(`img[src="${photo}"]`)).not.toBeNull()
  })

  it("a long emoji property name is shown whole (truncation is visual only)", async () => {
    const name = `Shri Ganesh 🙏 ${"निवास ".repeat(30)}`.trim()
    useDraft(draftRow({ properties: { property_type: "residential", name, city: "Delhi" }, order_files: [planRow("f1")] }))
    withOrder(<ReviewStep />)
    expect(await screen.findByText(name)).toBeInTheDocument()
  })

  it("links back to each step the customer might want to fix", async () => {
    useDraft(draftRow({ order_files: [planRow("f1")] }))
    withOrder(<ReviewStep />)
    await screen.findByText("1 file uploaded")
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/order/property-details")
    expect(screen.getByRole("link", { name: /Floor Plan/ })).toHaveAttribute("href", "/order/floor-plan")
    expect(screen.getByRole("link", { name: /Compass Direction/ })).toHaveAttribute("href", "/order/floor-plan")
  })

  it("the missing-plan warning is an alert that links back to the floor-plan step", async () => {
    useDraft(draftRow({ order_files: [] }))
    withOrder(<ReviewStep />)
    const alert = await screen.findByRole("alert")
    expect(within(alert).getByRole("link", { name: "Go back" })).toHaveAttribute("href", "/order/floor-plan")
  })

  it("after paying, the cleared draft does not bounce the customer to the details step or raise the warning", async () => {
    useDraft(draftRow({ order_files: [planRow("f1")] }))
    withOrder(<ReviewStep />)
    await userEvent.click(await screen.findByRole("button", { name: "pay ord-1" }))
    await nextTick()
    expect(nav().__router.push).toHaveBeenCalledWith("/order/submitted?order=ord-1")
    expect(nav().__router.replace).not.toHaveBeenCalled()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.getByText("Your property")).toBeInTheDocument() // reset state
  })

  it("an unnamed property is called 'Your property' and the city is shown", async () => {
    useDraft(draftRow({ properties: { property_type: "residential", name: "", city: "Bengaluru" }, order_files: [planRow("f1")] }))
    withOrder(<ReviewStep />)
    expect(await screen.findByText("Bengaluru")).toBeInTheDocument()
    expect(screen.getByText("Your property")).toBeInTheDocument()
  })
})

describe("Stepper (edge)", () => {
  const doneCount = (c: HTMLElement) => c.querySelectorAll('img[src="/order/step-done.svg"]').length

  it.each([
    [1, 0, "Property Type"],
    [2, 1, "Property Details"],
    [3, 2, "Floor Plan"],
    [4, 3, "Compass"],
    [5, 4, "Payment"],
    [6, 5, "Report"],
  ])("on step %i, %i step(s) are done and %s is the current one", (current, done, label) => {
    const { container } = render(<Stepper current={current} />)
    expect(doneCount(container)).toBe(done)
    const active = container.querySelectorAll("[aria-current]")
    expect(active).toHaveLength(1)
    expect(within(active[0] as HTMLElement).getByText(label)).toBeInTheDocument()
  })

  it("past the last step everything is done and nothing is current (report page)", () => {
    const { container } = render(<Stepper current={7} />)
    expect(doneCount(container)).toBe(6)
    expect(container.querySelector("[aria-current]")).toBeNull()
  })

  it("is a named list of six labelled steps", () => {
    render(<Stepper current={1} />)
    expect(within(screen.getByRole("list", { name: "Progress" })).getAllByRole("listitem")).toHaveLength(6)
  })
})

describe("SubmittedCard (edge)", () => {
  const base: SubmittedOrder = {
    orderNumber: "VST-7", title: "Villa", location: "Mohali, Punjab", status: "paid", amountPaise: 299900,
    expectedDeliveryAt: "2026-03-05T10:00:00Z", events: [], addCompassHref: null, addLocationHref: null,
  }
  const titles = ["Payment Confirmed", "Data Verification", "Report Preparation", "Report Ready"]
  const counts = () => ({ progress: screen.queryAllByText("In progress").length, pending: screen.queryAllByText("Pending").length })

  it.each([
    ["paid", 1, 2],
    ["data_verification", 1, 1],
    ["report_preparation", 1, 0],
    ["delivered", 0, 0],
  ])("status %s shows %i step in progress and %i pending", (status, progress, pending) => {
    render(<SubmittedCard order={{ ...base, status }} />)
    expect(counts()).toEqual({ progress, pending })
    expect(within(screen.getByRole("list")).getAllByRole("listitem").map((li) => titles.find((t) => li.textContent!.includes(t)))).toEqual(titles)
  })

  it("only completed steps show when they happened, in IST", () => {
    render(
      <SubmittedCard
        order={{ ...base, status: "report_preparation", events: [
          { status: "paid", created_at: "2026-03-01T18:30:00Z" },
          { status: "data_verification", created_at: "2026-03-02T04:00:00Z" },
          { status: "report_preparation", created_at: "2026-03-03T04:00:00Z" },
        ] }}
      />,
    )
    expect(screen.getByText("2 Mar 2026, 12:00 AM")).toBeInTheDocument() // 18:30Z is already tomorrow in India
    expect(screen.getByText("2 Mar 2026, 9:30 AM")).toBeInTheDocument()
    expect(screen.getByText("3 Mar 2026, 9:30 AM")).toBeInTheDocument()
    expect(screen.getAllByText(/, \d+:\d\d (AM|PM)$/)).toHaveLength(3) // the step now in progress (Report Ready) has no time yet
  })

  it("a done step with no recorded event shows no timestamp instead of 'Invalid Date'", () => {
    render(<SubmittedCard order={{ ...base, status: "data_verification", events: [] }} />)
    expect(screen.queryByText(/Invalid/)).toBeNull()
  })

  it("the estimate is shown in India time (a late-evening UTC instant is the next day)", () => {
    render(<SubmittedCard order={{ ...base, expectedDeliveryAt: "2026-03-05T20:30:00Z" }} />)
    expect(screen.getByText("Estimated delivery by 6 Mar 2026")).toBeInTheDocument()
  })

  it("a delivered order never promises a future date, even if one is stored", () => {
    render(<SubmittedCard order={{ ...base, status: "delivered", expectedDeliveryAt: "2030-01-01T00:00:00Z" }} />)
    expect(screen.queryByText(/Estimated delivery/)).toBeNull()
    expect(screen.getByText("Your report has been delivered")).toBeInTheDocument()
  })

  it.each([
    [299900, "Order ID #VST-7 • ₹2,999"],
    [0, "Order ID #VST-7 • ₹0"],
    [null, "Order ID #VST-7"],
  ])("a payment of %p paise reads %p", (amountPaise, text) => {
    render(<SubmittedCard order={{ ...base, amountPaise }} />)
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  // BUG: lib/data.ts:6 inrFromPaise prints "₹2,699.1" for 269910 paise; money must always show two decimals ("₹2,699.10").
  it.failing("a payment with odd paise keeps two decimals", () => {
    render(<SubmittedCard order={{ ...base, amountPaise: 269910 }} />)
    expect(screen.getByText("Order ID #VST-7 • ₹2,699.10")).toBeInTheDocument()
  })

  // BUG: components/order/submitted.tsx:38 only knows paid..delivered. A refunded/cancelled order (the page only redirects draft
  // and awaiting_payment) is rendered as "Payment Confirmed" in progress with the "payment has been confirmed" headline.
  // Fix: branch on cancelled/refunded in the page (redirect) or render a dedicated state.
  it.failing.each(["refunded", "cancelled"])("a %s order does not claim the payment is confirmed and in progress", (status) => {
    render(<SubmittedCard order={{ ...base, status }} />)
    expect(screen.queryByText("In progress")).toBeNull()
    expect(screen.queryByText(/payment has been confirmed/)).toBeNull()
  })

  // BUG: components/order/submitted.tsx:38 lastIndexOf("in_review") is -1, so a legacy/in-review order walks back to
  // "Payment Confirmed - In progress". Fix: map in_review onto report_preparation (done) / report_ready (active).
  it.failing("an in_review order shows Payment Confirmed as done", () => {
    render(<SubmittedCard order={{ ...base, status: "in_review" }} />)
    expect(counts().pending).toBeLessThan(3)
    expect(screen.getAllByRole("listitem")[0]).not.toHaveTextContent("In progress")
  })

  it("renders title and location verbatim, including emoji and long text", () => {
    const title = "🏠 श्री Ganesh Residency ".repeat(8).trim()
    render(<SubmittedCard order={{ ...base, title, location: "Chandigarh, Chandigarh" }} />)
    expect(screen.getByText(title)).toBeInTheDocument()
    expect(screen.getByText("Chandigarh, Chandigarh")).toBeInTheDocument()
  })

  it("offers both add-on links when both are available, with the right hrefs", () => {
    render(<SubmittedCard order={{ ...base, addCompassHref: "/reports/r/compass", addLocationHref: "/reports/r/location" }} />)
    expect(screen.getByRole("link", { name: "Add compass directions" })).toHaveAttribute("href", "/reports/r/compass")
    expect(screen.getByRole("link", { name: "Add location" })).toHaveAttribute("href", "/reports/r/location")
  })

  it("has no add-on links by default and always keeps support and reports links", () => {
    render(<SubmittedCard order={base} />)
    expect(screen.queryByRole("link", { name: "Add location" })).toBeNull()
    expect(screen.getByRole("link", { name: "Contact Support" })).toHaveAttribute("href", "mailto:contact@totalvastu.com")
    expect(screen.getByRole("link", { name: "Go to My Reports" })).toHaveAttribute("href", "/reports")
    expect(screen.getByRole("link", { name: "View details" })).toHaveAttribute("href", "/reports")
  })

  it("has exactly one page heading", () => {
    render(<SubmittedCard order={base} />)
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  })
})

describe("AddCompass after payment (edge)", () => {
  const none = { entrance: null, center: null, lastWall: null }
  const photo = (body: unknown, ok = true) => (global.fetch as jest.Mock).mockResolvedValue({ ok, status: ok ? 200 : 422, json: async () => body })

  it("final (saved) directions cannot be removed, but an unsaved photo reading can", async () => {
    const { container } = render(<AddCompass orderId="o1" initial={{ ...none, entrance: { deg: 90, cardinal: "E" } }} />)
    expect(screen.getByText("90° E")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove Entrance direction" })).toBeNull()
    photo({ heading_deg: 10, cardinal: "N" })
    await user().upload(fileInputs(container)[1]!, png("c.png"))
    expect(await screen.findByText("Not saved yet")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Remove Center direction" }))
    expect(await screen.findByRole("button", { name: "Upload Center compass direction" })).toBeInTheDocument()
    expect(sb.rpc).not.toHaveBeenCalled()
  })

  it("nothing is stored until Save directions, which then stores the photo readings and marks them saved", async () => {
    const { container } = render(<AddCompass orderId="o1" initial={none} />)
    photo({ heading_deg: 270, cardinal: "W" })
    await user().upload(fileInputs(container)[0]!, png("c.png"))
    await screen.findByText("Not saved yet")
    expect(sb.rpc).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
    await screen.findByText("Direction Saved")
    expect(sb.rpc).toHaveBeenCalledWith("save_compass_heading", { p_order: "o1", p_slot: "entrance", p_deg: 270, p_cardinal: "W" })
    expect(screen.queryByRole("button", { name: "Save directions" })).toBeNull() // still-open slots only matter in manual mode
  })

  it("Save directions is absent in photo mode with nothing pending, and disabled in manual mode until typed", async () => {
    render(<AddCompass orderId="o1" initial={none} />)
    expect(screen.queryByRole("button", { name: "Save directions" })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    expect(screen.getByRole("button", { name: "Save directions" })).toBeDisabled()
  })

  it("a refused store keeps the reading as unsaved with a visible reason", async () => {
    const { container } = render(<AddCompass orderId="o1" initial={none} />)
    sb.rpc.mockReturnValue(Promise.resolve({ error: { message: "order_locked" } }) as never)
    photo({ heading_deg: 270, cardinal: "W" })
    await user().upload(fileInputs(container)[0]!, png("c.png"))
    await userEvent.click(await screen.findByRole("button", { name: "Save directions" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to save compass reading to order")
    expect(screen.getByText("Not saved yet")).toBeInTheDocument()
  })

  it("an expired session while saving signs the customer out and back in", async () => {
    render(<AddCompass orderId="o1" initial={none} />)
    sb.rpc.mockReturnValue(Promise.resolve({ error: { code: "42501", message: "denied" } }) as never)
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    fireEvent.change(screen.getByLabelText(/Entrance direction/), { target: { value: "10" } })
    await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
    await waitFor(() => expect(goToSignIn).toHaveBeenCalled())
  })

  it("a typed out-of-range heading never reaches the database", async () => {
    render(<AddCompass orderId="o1" initial={none} />)
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    fireEvent.change(screen.getByLabelText(/Entrance direction/), { target: { value: "400" } })
    expect(screen.getByLabelText(/Entrance direction/)).toHaveValue(null)
    expect(screen.getByRole("button", { name: "Save directions" })).toBeDisabled()
  })
})

describe("AddLocation (edge)", () => {
  it("the link field is required, a url input, and described by the hint", () => {
    render(<AddLocation orderId="o1" />)
    const input = screen.getByLabelText("Google Maps link")
    expect(input).toBeRequired()
    expect(input).toHaveAttribute("type", "url")
    expect(input).toHaveAttribute("maxLength", "2048")
    expect(input).toHaveAccessibleDescription(/tap Share/)
  })

  it("an empty submit is stopped by the browser before reaching the server", async () => {
    render(<AddLocation orderId="o1" />)
    await userEvent.click(screen.getByRole("button", { name: "Save location" }))
    expect(mockLocation).not.toHaveBeenCalled()
  })

  it("saves and goes to the order status page", async () => {
    mockLocation.mockResolvedValue({})
    render(<AddLocation orderId="o-42" />)
    await userEvent.type(screen.getByLabelText("Google Maps link"), "https://maps.app.goo.gl/abc")
    await userEvent.click(screen.getByRole("button", { name: "Save location" }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/order/submitted?order=o-42"))
    expect(mockLocation).toHaveBeenCalledWith("o-42", "https://maps.app.goo.gl/abc")
  })

  it.each([
    "That doesn't look like a Google Maps link.",
    "This order already has a location.",
    "We couldn't read the coordinates from that link. Try Share > Copy link in Google Maps.",
  ])("shows the server's message %p as an alert and stays on the page", async (message) => {
    mockLocation.mockResolvedValue({ error: message })
    render(<AddLocation orderId="o1" />)
    await userEvent.type(screen.getByLabelText("Google Maps link"), "https://example.com/x")
    await userEvent.click(screen.getByRole("button", { name: "Save location" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(message)
    expect(nav().__router.push).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Save location" })).toBeEnabled()
  })

  it("shows Saving… and blocks a second submit while the first is running", async () => {
    let finish!: (v: unknown) => void
    mockLocation.mockReturnValue(new Promise((r) => (finish = r)))
    render(<AddLocation orderId="o1" />)
    await userEvent.type(screen.getByLabelText("Google Maps link"), "https://maps.app.goo.gl/abc")
    await userEvent.dblClick(screen.getByRole("button", { name: "Save location" }))
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled()
    expect(mockLocation).toHaveBeenCalledTimes(1)
    await act(async () => finish({}))
  })

  it("a failed attempt's alert goes away after a successful retry", async () => {
    mockLocation.mockResolvedValueOnce({ error: "nope" }).mockResolvedValueOnce({})
    render(<AddLocation orderId="o1" />)
    await userEvent.type(screen.getByLabelText("Google Maps link"), "https://maps.app.goo.gl/abc")
    await userEvent.click(screen.getByRole("button", { name: "Save location" }))
    await screen.findByRole("alert")
    await userEvent.click(screen.getByRole("button", { name: "Save location" }))
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  })
})
