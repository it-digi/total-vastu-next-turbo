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

async function typeCenter() {
  render(<AddCompass orderId="o1" initial={initial} />)
  await userEvent.click(screen.getByRole("button", { name: "Enter Manually" }))
  await userEvent.type(screen.getByLabelText(/Center direction \(/), "45")
  await userEvent.click(screen.getByRole("button", { name: "Save Center direction" }))
}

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
  it("saves a missing direction after confirmation, and locks it", async () => {
    window.confirm = jest.fn(() => true)
    await typeCenter()
    expect(await screen.findByText("45° NE")).toBeInTheDocument()
    expect(window.confirm).toHaveBeenCalledWith("Save 45° NE? You can't change it afterwards.")
    expect(screen.queryByRole("button", { name: "Remove Center direction" })).toBeNull()
  })
  it("saves nothing when the customer cancels", async () => {
    window.confirm = jest.fn(() => false)
    await typeCenter()
    await waitFor(() => expect(window.confirm).toHaveBeenCalled())
    expect(sb.rpc).not.toHaveBeenCalled()
  })
})
