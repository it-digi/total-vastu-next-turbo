import { toCardinal } from "../../components/order/upload-utils"
import { canAddCompass } from "../compass"

const order = { status: "paid", compass_entrance_deg: 10, compass_center_deg: null, compass_last_wall_deg: 20 }

describe("canAddCompass", () => {
  it("allows a paid order with a missing direction", () => expect(canAddCompass(order)).toBe(true))
  it("refuses when all three exist", () => expect(canAddCompass({ ...order, compass_center_deg: 0 })).toBe(false))
  it("refuses unpaid and delivered orders", () => {
    expect(canAddCompass({ ...order, status: "draft" })).toBe(false)
    expect(canAddCompass({ ...order, status: "delivered" })).toBe(false)
  })
})

describe("toCardinal", () => {
  it("maps degrees to a direction", () => {
    expect([0, 45, 225, 360].map(toCardinal)).toEqual(["N", "NE", "SW", "N"])
  })
})
