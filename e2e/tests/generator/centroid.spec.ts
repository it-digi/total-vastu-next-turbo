import { expect, test } from "../../fixtures"
import type { CentroidMode } from "../../support/ai"
import { WorkspacePage } from "../../pages/workspace.page"

type Plot = { x: number; y: number }

test.describe("report generator: AI floor-plan centroid", () => {
  test("a good answer fills the plot (unconfirmed) and the panel says no compass was recorded", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    const workspace = new WorkspacePage(await openAs(generator))
    await workspace.open(order.id)
    await workspace.expectSaved()

    const { geometry } = (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data!
    expect(geometry.plot).toHaveLength(4) // the closing vertex of the 5-point boundary is dropped
    expect(geometry.centreMode).toBe("builtup_centroid")
    expect(geometry.isPlotConfirmed).toBe(false) // a person still confirms the plot
    for (const p of [...(geometry.plot as Plot[]), geometry.centre as Plot]) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)
    }
    const panel = await workspace.openCustomerPanel()
    await expect(panel.getByText("The customer did not record compass readings.")).toBeVisible()
  })

  const UNUSABLE: CentroidMode[] = ["zero-size", "empty-boundary", "nan", "500", "garbage"]
  for (const mode of UNUSABLE) {
    test(`an unusable answer (${mode}) is ignored: nothing saved, no crash`, async ({ factory, openAs, db, ai }) => {
      await ai.setCentroid(mode)
      const generator = await factory.createGenerator()
      const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
      const page = await openAs(generator)
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(e.message))
      const workspace = new WorkspacePage(page)
      await workspace.open(order.id)
      await expect.poll(async () => (await ai.calls()).centroid).toBeGreaterThan(0)
      await workspace.goTo("1. Geometry & Rooms")
      await expect(page.getByRole("button", { name: "Plot Polygon" })).toBeVisible() // the editor still works
      await page.waitForTimeout(1500) // longer than the autosave delay
      const { data } = await db.from("report_workspaces").select("floor_key").eq("order_id", order.id)
      expect(data).toEqual([])
      expect(errors).toEqual([])
    })
  }
})
