import { goToSignIn } from "../../lib/auth/expired"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { fakeSupabase, nav } from "../../test-utils/supabase"

const mockBrowser = jest.fn()
const mockSave = jest.fn()
const mockName = jest.fn()
jest.mock("../../lib/auth/expired", () => ({ goToSignIn: jest.fn() }))
jest.mock("../../lib/supabase/client", () => ({ createClient: (...a: unknown[]) => mockBrowser(...a) }))
jest.mock("../../app/order/actions", () => ({ saveOrderDetails: (...a: unknown[]) => mockSave(...a), saveCustomerName: (...a: unknown[]) => mockName(...a) }))
jest.mock("../site-header", () => ({ SiteHeader: () => <header>site header</header> }))
jest.mock("../payments/payment-panel", () => ({
  PaymentPanel: (p: { disabled?: boolean; refId: string | null; onPaid: () => void }) => (
    <button disabled={p.disabled} onClick={p.onPaid}>{`pay ${p.refId}`}</button>
  ),
}))

import { AuthShell } from "../auth/auth-card"
import { PageShell } from "../page-shell"
import { FloorPlanStep } from "../order/floor-plan"
import { OrderProvider, useOrder } from "../order/order-context"
import { OrderShell } from "../order/order-shell"
import { PropertyDetailsStep } from "../order/property-details"
import { PropertyTypeStep } from "../order/property-type"
import { ReviewStep } from "../order/review"
import { Stepper } from "../order/stepper"
import { SubmittedCard, type SubmittedOrder } from "../order/submitted"

const png = (name = "plan.png", type = "image/png", size = 10) => new File([new Uint8Array(size)], name, { type })
const user = () => userEvent.setup({ applyAccept: false })

let order: ReturnType<typeof useOrder>
function Probe() {
  // eslint-disable-next-line react-hooks/globals -- the test harness exposes the live context to assertions
  order = useOrder()
  return null
}
const withOrder = (ui: React.ReactNode) =>
  render(
    <OrderProvider>
      <Probe />
      {ui}
    </OrderProvider>,
  )

const draftRow = (over: Record<string, unknown> = {}) => ({
  id: "ord-1",
  compass_entrance_deg: null, compass_entrance_cardinal: null, compass_center_deg: null, compass_center_cardinal: null,
  compass_last_wall_deg: null, compass_last_wall_cardinal: null,
  properties: { property_type: "industrial", name: "Mill", city: "Delhi" },
  order_files: [
    { id: "f2", kind: "floor_plan", storage_path: "u/o/b.pdf", file_name: "b.pdf", size_bytes: 2, created_at: "2" },
    { id: "f1", kind: "floor_plan", storage_path: "u/o/a.png", file_name: "a.png", size_bytes: 1, created_at: "1" },
    { id: "ph", kind: "compass_center", storage_path: "u/o/c.png", file_name: "c.png", size_bytes: 1, created_at: "0" },
  ],
  ...over,
})

let sb: ReturnType<typeof fakeSupabase>
beforeEach(() => {
  jest.clearAllMocks()
  mockName.mockResolvedValue({})
  sb = fakeSupabase({ tables: { orders: { data: null } } })
  mockBrowser.mockReturnValue(sb)
  URL.createObjectURL = jest.fn(() => "blob:x")
  global.fetch = jest.fn() as never
})

describe("OrderProvider", () => {
  it("starts empty when the customer has no open order", async () => {
    withOrder(null)
    await waitFor(() => expect(order.ready).toBe(true))
    expect(order).toMatchObject({ orderId: null, propertyName: "", floorPlans: [], compass: { entrance: null, center: null, lastWall: null } })
  })

  it("resumes the open order: property, floor plans in upload order (photos ignored) and AI readings", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ compass_entrance_deg: 12.5, compass_entrance_cardinal: "NNE", compass_center_deg: 90, compass_center_cardinal: null, compass_last_wall_deg: 0, compass_last_wall_cardinal: "N" }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(null)
    await waitFor(() => expect(order.ready).toBe(true))
    expect(order.orderId).toBe("ord-1")
    expect([order.propertyType, order.propertyName, order.city]).toEqual(["industrial", "Mill", "Delhi"])
    expect(order.floorPlans.map((f) => f.name)).toEqual(["a.png", "b.pdf"])
    expect(order.floorPlans[0]!.url).toBe("https://signed.test/u/o/a.png")
    expect(order.compass).toEqual({ entrance: { deg: 12.5, cardinal: "NNE" }, center: { deg: 90, cardinal: "" }, lastWall: { deg: 0, cardinal: "N" } })
  })

  it("an order without a property keeps the defaults", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ properties: null, order_files: [] }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(null)
    await waitFor(() => expect(order.ready).toBe(true))
    expect([order.propertyType, order.propertyName, order.city]).toEqual(["residential", "", "Mohali"])
  })

  it("saveDetails stores the draft and remembers its id; a failure is reported", async () => {
    withOrder(null)
    await waitFor(() => expect(order.ready).toBe(true))
    mockSave.mockResolvedValueOnce({ orderId: "new-1" })
    await act(async () => void (await order.saveDetails({ propertyName: "Villa", city: "Delhi" })))
    expect(mockSave).toHaveBeenCalledWith({ propertyType: "residential", propertyName: "Villa", city: "Delhi" })
    expect(order.orderId).toBe("new-1")
    mockSave.mockResolvedValueOnce({ error: "nope" })
    let res: { error?: string } = {}
    await act(async () => void (res = await order.saveDetails()))
    expect(res.error).toBe("nope")
    mockSave.mockResolvedValueOnce({})
    await act(async () => void (res = await order.saveDetails()))
    expect(res.error).toBe("Couldn't save your details.")
  })

  describe("floor plan upload", () => {
    const ready = async () => {
      sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) }, order_files: { data: { id: "new-file" } } } })
      mockBrowser.mockReturnValue(sb)
      withOrder(null)
      await waitFor(() => expect(order.ready).toBe(true))
    }
    const add = async (f: File) => {
      let r: { error?: string } = {}
      await act(async () => void (r = await order.addFloorPlan(f)))
      return r
    }

    it("validates before touching storage", async () => {
      await ready()
      sb.storage.from.mockClear()
      expect((await add(png("x.txt", "text/plain"))).error).toBe("Please upload a PDF, JPG or PNG file.")
      expect((await add(png("e.png", "image/png", 0))).error).toBe("That file is empty.")
      expect((await add(png("big.png", "image/png", 10 * 1024 * 1024 + 1))).error).toBe("File is larger than 10 MB.")
      expect(sb.storage.from).not.toHaveBeenCalled()
    })
    it("needs a saved draft and a session", async () => {
      withOrder(null)
      await waitFor(() => expect(order.ready).toBe(true))
      expect((await add(png())).error).toBe("Please save your property details first.")
      await ready()
      sb.auth.getUser.mockResolvedValueOnce({ data: { user: null } } as never)
      await add(png())
      expect(goToSignIn).toHaveBeenCalled()
    })
    it("stores the file, records the row and lists it", async () => {
      await ready()
      expect(await add(png("plan.png"))).toEqual({ error: undefined })
      expect(order.floorPlans.map((f) => f.name)).toEqual(["plan.png"])
    })
    it("a storage failure is reported and no row is written", async () => {
      await ready()
      sb.storage.from.mockReturnValue({ upload: jest.fn(async () => ({ error: { message: "x" } })) } as never)
      expect((await add(png())).error).toBe("Upload failed. Please try again.")
    })
    it("a row failure removes the stored object, naming the 5-plan limit", async () => {
      await ready()
      const remove = jest.fn(async () => ({ error: null }))
      sb.storage.from.mockReturnValue({ upload: jest.fn(async () => ({ error: null })), remove } as never)
      sb.from.mockReturnValue(Object.assign(Promise.resolve({ data: null, error: { message: "floor_plan_limit" } }), { insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { message: "floor_plan_limit" } }) }) }) }) as never)
      expect((await add(png())).error).toBe("You can upload up to 5 floor plans.")
      expect(remove).toHaveBeenCalled()
      sb.from.mockReturnValue({ insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { message: "other" } }) }) }) } as never)
      expect((await add(png())).error).toBe("Upload failed. Please try again.")
    })
    it("removing a plan deletes it; a failed delete keeps it", async () => {
      sb = fakeSupabase({ tables: { orders: { data: draftRow() }, order_files: { data: null } } })
      mockBrowser.mockReturnValue(sb)
      withOrder(null)
      await waitFor(() => expect(order.ready).toBe(true))
      await act(async () => void (await order.removeFloorPlan(order.floorPlans[0]!)))
      expect(order.floorPlans.map((f) => f.name)).toEqual(["b.pdf"])
      sb.from.mockReturnValue({ delete: () => ({ eq: async () => ({ error: { message: "x" } }) }) } as never)
      await act(async () => void (await order.removeFloorPlan(order.floorPlans[0]!)))
      expect(order.floorPlans).toHaveLength(1)
    })
  })

  describe("compass", () => {
    const answer = (body: unknown, ok = true, status = 200) =>
      (global.fetch as jest.Mock).mockResolvedValue({ ok, status, json: async () => body })
    const setC = async (file = png("c.png")) => {
      let r: { error?: string } = {}
      await act(async () => void (r = await order.setCompass("center", file)))
      return r
    }
    const open = async () => {
      sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) } } })
      mockBrowser.mockReturnValue(sb)
      withOrder(null)
      await waitFor(() => expect(order.ready).toBe(true))
    }

    it("needs a saved draft", async () => {
      withOrder(null)
      await waitFor(() => expect(order.ready).toBe(true))
      expect((await setC()).error).toBe("Please save your property details first.")
    })
    it("stores the AI reading on the order", async () => {
      await open()
      answer({ heading_deg: 200, cardinal: "s" })
      expect(await setC()).toEqual({})
      expect(order.compass.center).toEqual({ deg: 200, cardinal: "S" })
      expect(sb.rpc).toHaveBeenCalledWith("save_compass_heading", { p_order: "ord-1", p_slot: "center", p_deg: 200, p_cardinal: "S" })
    })
    it("stores an empty cardinal when the service gives none", async () => {
      await open()
      answer({ heading_deg: 10 })
      await setC()
      expect(sb.rpc).toHaveBeenCalledWith("save_compass_heading", expect.objectContaining({ p_cardinal: "" }))
    })
    it("surfaces detection errors without storing anything", async () => {
      await open()
      answer({}, true)
      expect((await setC()).error).toMatch(/Could not detect compass heading/)
      expect(sb.rpc).not.toHaveBeenCalled()
    })
    it("reports a save failure and leaves the slot empty", async () => {
      await open()
      answer({ heading_deg: 10 })
      sb.rpc.mockReturnValue(Object.assign(Promise.resolve({ error: { message: "order_locked" } })) as never)
      expect((await setC()).error).toBe("Failed to save compass reading to order. Please try again.")
      expect(order.compass.center).toBeNull()
    })
    it("clearing removes it from the database; a failed clear keeps it shown", async () => {
      await open()
      answer({ heading_deg: 10, cardinal: "N" })
      await setC()
      sb.rpc.mockReturnValue(Promise.resolve({ error: { message: "x" } }) as never)
      await act(async () => void (await order.clearCompass("center")))
      expect(order.compass.center).not.toBeNull()
      sb.rpc.mockReturnValue(Promise.resolve({ error: null }) as never)
      await act(async () => void (await order.clearCompass("center")))
      expect(order.compass.center).toBeNull()
    })
    it("clearing before any draft exists just empties the slot", async () => {
      withOrder(null)
      await waitFor(() => expect(order.ready).toBe(true))
      await act(async () => void (await order.clearCompass("entrance")))
      expect(sb.rpc).not.toHaveBeenCalled()
    })
  })

  it("update and reset change the in-memory state", async () => {
    withOrder(null)
    await waitFor(() => expect(order.ready).toBe(true))
    act(() => order.update({ propertyName: "X", propertyType: "industrial" }))
    expect(order.propertyName).toBe("X")
    act(() => order.reset())
    expect(order.propertyName).toBe("")
  })

  it("useOrder outside the provider is a programming error", () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined)
    expect(() => render(<Probe />)).toThrow("useOrder must be used inside OrderProvider")
  })
})

describe("PropertyTypeStep", () => {
  it("choosing a type records it and goes to the details", async () => {
    withOrder(<PropertyTypeStep />)
    await userEvent.click(screen.getByRole("link", { name: /Industrial/ }))
    expect(order.propertyType).toBe("industrial")
    expect(screen.getByRole("link", { name: /Residential/ })).toHaveAttribute("href", "/order/property-details")
  })
})

describe("PropertyDetailsStep", () => {
  it("saves the details and continues to the floor-plan step", async () => {
    mockSave.mockResolvedValue({ orderId: "o1" })
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await waitFor(() => expect(order.ready).toBe(true))
    await userEvent.type(screen.getByLabelText("Property name"), "  My Villa ")
    await userEvent.selectOptions(screen.getByLabelText("Select city"), "Delhi")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/order/floor-plan"))
    expect(mockSave).toHaveBeenCalledWith({ propertyType: "residential", propertyName: "My Villa", city: "Delhi" })
    expect(mockName).toHaveBeenCalledWith("Asha")
  })
  it("sends the Google Maps link with the details", async () => {
    mockSave.mockResolvedValue({ orderId: "o1" })
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await waitFor(() => expect(order.ready).toBe(true))
    await userEvent.type(screen.getByLabelText("Property name"), "x")
    await userEvent.type(screen.getByLabelText(/Google Maps link/), "https://maps.app.goo.gl/abc")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ mapsUrl: "https://maps.app.goo.gl/abc" })))
  })
  it("does not save the property when the name is refused", async () => {
    mockName.mockResolvedValue({ error: "Enter your name" })
    withOrder(<PropertyDetailsStep initialName=" " />)
    await waitFor(() => expect(order.ready).toBe(true))
    await userEvent.type(screen.getByLabelText("Property name"), "x")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByText("Enter your name")).toBeInTheDocument()
    expect(mockSave).not.toHaveBeenCalled()
  })
  it("shows the server's message and stays put on failure", async () => {
    mockSave.mockResolvedValue({ error: "Enter a property name" })
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    await waitFor(() => expect(order.ready).toBe(true))
    await userEvent.type(screen.getByLabelText("Property name"), "x")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByText("Enter a property name")).toBeInTheDocument()
    expect(nav().__router.push).not.toHaveBeenCalled()
  })
  it("starts from the saved draft", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<PropertyDetailsStep initialName="Asha" />)
    expect(await screen.findByDisplayValue("Mill")).toBeInTheDocument()
  })
})

describe("FloorPlanStep", () => {
  const files = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]'))
  const reading = (a: string | null, b: string | null, c: string | null) => ({
    compass_entrance_deg: a && 100, compass_entrance_cardinal: a, compass_center_deg: b && 200, compass_center_cardinal: b, compass_last_wall_deg: c && 300, compass_last_wall_cardinal: c,
  })

  it("sends a customer with no saved details back to the details step", async () => {
    withOrder(<FloorPlanStep />)
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith("/order/property-details"))
  })
  it("lets the customer continue with a floor plan and missing directions", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [{ id: "f", kind: "floor_plan", storage_path: "p", file_name: "a.png", size_bytes: 1, created_at: "1" }], ...reading("E", null, null) }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<FloorPlanStep />)
    expect(await screen.findByText("Upload Successful")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continue to Review & Payment" })).toBeEnabled()
    expect(screen.getByText("100° E")).toBeInTheDocument()
  })
  it("moves on to review from a complete step", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [{ id: "f", kind: "floor_plan", storage_path: "p", file_name: "a.png", size_bytes: 1, created_at: "1" }], ...reading("E", "S", "W") }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<FloorPlanStep />)
    const next = await screen.findByRole("button", { name: "Continue to Review & Payment" })
    await waitFor(() => expect(next).toBeEnabled())
    await userEvent.click(next)
    expect(nav().__router.push).toHaveBeenCalledWith("/order/review")
  })
  it("uploads a plan through the file picker and shows a failure message", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) }, order_files: { data: { id: "n" } } } })
    mockBrowser.mockReturnValue(sb)
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    const u = user()
    await u.upload(files(container)[0]!, png("bad.txt", "text/plain"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Please upload a PDF, JPG or PNG file.")
    await u.upload(files(container)[0]!, png("ok.png"))
    expect(await screen.findByText("Upload Successful")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Upload Another Plan" })).toBeInTheDocument()
    await u.click(screen.getByRole("button", { name: "Remove ok.png" }))
  })
  it("reads a compass photo and offers removal", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) } } })
    mockBrowser.mockReturnValue(sb)
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200, json: async () => ({ heading_deg: 56, cardinal: "NE" }) })
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    await user().upload(files(container)[1]!, png("compass.png"))
    expect(await screen.findByText("56° NE")).toBeInTheDocument()
    await user().click(screen.getByRole("button", { name: "Remove Entrance direction" }))
    await waitFor(() => expect(screen.queryByText("56° NE")).toBeNull())
  })
  it("saves a typed heading with its direction letters", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    await userEvent.type(screen.getByLabelText(/Entrance direction \(/), "225")
    await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
    expect(await screen.findByText("225° SW")).toBeInTheDocument()
    expect(sb.rpc).toHaveBeenCalledWith("save_compass_heading", { p_order: "ord-1", p_slot: "entrance", p_deg: 225, p_cardinal: "SW" })
    expect(global.fetch).not.toHaveBeenCalled()
  })
  it("says so when a typed heading cannot be saved", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) } }, rpc: { save_compass_heading: { error: { message: "order_locked" } } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    await userEvent.type(screen.getByLabelText(/Center direction \(/), "10")
    await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
    expect(await screen.findByText(/Failed to save compass reading/)).toBeInTheDocument()
  })
  it("shows why a compass photo was refused", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [] }) } } })
    mockBrowser.mockReturnValue(sb)
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 422, json: async () => ({}) })
    const { container } = withOrder(<FloorPlanStep />)
    await screen.findByText("Upload Floor Plan")
    await user().upload(files(container)[2]!, png("c.png"))
    expect(await screen.findByText(/Could not process compass image/)).toBeInTheDocument()
  })
})

describe("ReviewStep", () => {
  const reading = { compass_entrance_deg: 1, compass_entrance_cardinal: "N", compass_center_deg: 2, compass_center_cardinal: "N", compass_last_wall_deg: 3, compass_last_wall_cardinal: "N" }
  const plan = [{ id: "f", kind: "floor_plan", storage_path: "p", file_name: "a.png", size_bytes: 1, created_at: "1" }]

  it("blocks payment until there is a floor plan", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: [], compass_entrance_deg: 1, compass_entrance_cardinal: "N" }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<ReviewStep />)
    expect(await screen.findByText("1 direction recorded")).toBeInTheDocument()
    expect(screen.getByText("0 files uploaded")).toBeInTheDocument()
    expect(screen.getByRole("alert")).toHaveTextContent("upload your floor plan")
    expect(screen.getByRole("button", { name: /pay/ })).toBeDisabled()
  })
  it("a floor plan alone is enough to pay", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: plan }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<ReviewStep />)
    expect(await screen.findByText("1 file uploaded")).toBeInTheDocument()
    expect(screen.getByText("0 directions recorded")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /pay/ })).toBeEnabled()
  })
  it("a complete order can be paid, and paying clears the draft and moves on", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ order_files: plan, ...reading }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<ReviewStep />)
    expect(await screen.findByText("3 directions recorded")).toBeInTheDocument()
    expect(screen.getByText("Industrial")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "pay ord-1" }))
    expect(nav().__router.push).toHaveBeenCalledWith("/order/submitted?order=ord-1")
    expect(order.orderId).toBeNull()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
  it("with no draft it sends the customer back instead of nagging about a floor plan", async () => {
    sb = fakeSupabase({ tables: { orders: { data: null } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<ReviewStep />)
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith("/order/property-details"))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
  it("a residential draft shows its type and plural file wording", async () => {
    sb = fakeSupabase({ tables: { orders: { data: draftRow({ properties: { property_type: "residential", name: "", city: "Mohali" }, order_files: [...plan, { ...plan[0]!, id: "g", created_at: "2" }], ...reading }) } } })
    mockBrowser.mockReturnValue(sb)
    withOrder(<ReviewStep />)
    expect(await screen.findByText("2 files uploaded")).toBeInTheDocument()
    expect(screen.getByText("Your property")).toBeInTheDocument()
    expect(screen.getByText("Residential")).toBeInTheDocument()
  })
})

describe("Stepper and shells", () => {
  it("marks done, active and pending steps", () => {
    render(<Stepper current={3} />)
    const items = screen.getAllByRole("listitem")
    expect(items).toHaveLength(6)
    expect(screen.getByText("Floor Plan").closest("[aria-current]")).toHaveAttribute("aria-current", "step")
    expect(screen.getByText("05")).toBeInTheDocument()
  })
  it("OrderShell shows the stepper and footer when asked", () => {
    const { rerender } = render(<OrderShell current={2} footer><p>body</p></OrderShell>)
    expect(screen.getByRole("list", { name: "Progress" })).toBeInTheDocument()
    expect(screen.getByText(/Harmonious Spaces/)).toBeInTheDocument()
    rerender(<OrderShell><p>body</p></OrderShell>)
    expect(screen.queryByRole("list", { name: "Progress" })).toBeNull()
  })
  it("AuthShell and PageShell wrap their content", () => {
    render(<AuthShell>inside</AuthShell>)
    expect(screen.getByText("inside")).toBeInTheDocument()
    render(<PageShell footer={<span>legal</span>}><p>content</p></PageShell>)
    expect(screen.getByText("content")).toBeInTheDocument()
    expect(screen.getByText("legal")).toBeInTheDocument()
    render(<PageShell><p>no footer</p></PageShell>)
  })
})

describe("SubmittedCard", () => {
  const base: SubmittedOrder = { orderNumber: "VST-7", title: "Villa", location: "Mohali, Punjab", status: "paid", amountPaise: 299900, expectedDeliveryAt: "2026-03-05T10:00:00Z", events: [{ status: "paid", created_at: "2026-03-01T10:00:00Z" }], addCompassHref: null, addLocationHref: null }
  it("shows the timeline from the order status with the price and the promised date", () => {
    render(<SubmittedCard order={base} />)
    expect(screen.getByText("Order ID #VST-7 • ₹2,999")).toBeInTheDocument()
    expect(screen.getByText("In progress")).toBeInTheDocument()
    expect(screen.getAllByText("Pending")).toHaveLength(2)
    expect(screen.getByText("Estimated delivery by 5 Mar 2026")).toBeInTheDocument()
    expect(screen.getByText("1 Mar 2026, 3:30 PM")).toBeInTheDocument()
  })
  it("offers to add compass directions only when given a link", () => {
    const { rerender } = render(<SubmittedCard order={base} />)
    expect(screen.queryByRole("link", { name: "Add compass directions" })).toBeNull()
    rerender(<SubmittedCard order={{ ...base, addCompassHref: "/reports/x/compass" }} />)
    expect(screen.getByRole("link", { name: "Add compass directions" })).toHaveAttribute("href", "/reports/x/compass")
  })
  it("a delivered order says so and has no pending steps", () => {
    render(<SubmittedCard order={{ ...base, status: "delivered", amountPaise: null }} />)
    expect(screen.getByText("Your report has been delivered")).toBeInTheDocument()
    expect(screen.getByText("Order ID #VST-7")).toBeInTheDocument()
    expect(screen.queryByText("Pending")).toBeNull()
  })
  it("falls back to the standard estimate when no date was promised", () => {
    render(<SubmittedCard order={{ ...base, expectedDeliveryAt: null, status: "weird" }} />)
    expect(screen.getByText("Estimated delivery within 24 to 48 hours")).toBeInTheDocument()
    expect(screen.getByText("In progress")).toBeInTheDocument()
  })
})
