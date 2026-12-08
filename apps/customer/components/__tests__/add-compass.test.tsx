import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { fakeSupabase } from "../../test-utils/supabase"

const mockBrowser = jest.fn()
jest.mock("../../lib/supabase/client", () => ({ createClient: () => mockBrowser() }))

import { AddCompass } from "../order/add-compass"

const initial = { entrance: { deg: 90, cardinal: "E" }, center: null, lastWall: null }
let sb: ReturnType<typeof fakeSupabase>
beforeEach(() => {
  sb = fakeSupabase()
  mockBrowser.mockReturnValue(sb)
})

describe("AddCompass (after payment)", () => {
  it("never offers to remove or re-enter a saved direction", async () => {
    render(<AddCompass orderId="o1" initial={initial} />)
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    expect(screen.getByText("90° E")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove Entrance direction" })).toBeNull()
    expect(screen.queryByLabelText(/Entrance direction \(/)).toBeNull()
  })
  it.each([
    ["361", "36"],
    ["999", "99"],
    ["1000", "100"],
    ["-5", "5"],
    ["12.5", "12.5"], // kept as typed (never silently 125); step=1 rejects it on Save
    ["360", "360"],
  ])("typing %s leaves %s: nothing above 360 can be entered", async (typed, kept) => {
    render(<AddCompass orderId="o1" initial={initial} />)
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    const input = screen.getByLabelText(/Center direction \(/)
    await userEvent.type(input, typed)
    expect(input).toHaveDisplayValue(kept)
  })
  it("saves every typed direction with one button, without a popup, and locks them", async () => {
    window.confirm = jest.fn()
    render(<AddCompass orderId="o1" initial={initial} />)
    await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
    await userEvent.type(screen.getByLabelText(/Center direction \(/), "45")
    await userEvent.type(screen.getByLabelText(/Last Wall direction \(/), "300")
    await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
    expect(await screen.findByText("300° WNW")).toBeInTheDocument()
    expect(screen.getByText("45° NE")).toBeInTheDocument()
    expect(sb.rpc).toHaveBeenCalledTimes(2)
    expect(window.confirm).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: "Remove Center direction" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Save directions" })).toBeNull()
  })
  it("only reads a photo: it is stored when Save directions is pressed", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ heading_deg: 56, cardinal: "NE" }) })
    const { container } = render(<AddCompass orderId="o1" initial={initial} />)
    const photo = new File(["x"], "c.png", { type: "image/png" })
    await userEvent.upload(container.querySelectorAll<HTMLInputElement>('input[type="file"]')[1]!, photo)
    expect(await screen.findByText("Not saved yet")).toBeInTheDocument()
    expect(sb.rpc).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "Save directions" }))
    await waitFor(() => expect(screen.queryByText("Not saved yet")).toBeNull())
    expect(sb.rpc).toHaveBeenCalledWith("save_compass_heading", { p_order: "o1", p_slot: "center", p_deg: 56, p_cardinal: "NE" })
  })
})
