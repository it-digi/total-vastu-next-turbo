import type { Page } from "@playwright/test"
import { expect, test } from "../../fixtures"
import { WorkspacePage } from "../../pages/workspace.page"

/** Real mouse input on the plan stage: the pointer handling is what the unit tests can only approximate. */
async function stagePoint(page: Page, fx: number, fy: number) {
  const box = (await page.locator("div.cursor-crosshair").boundingBox())!
  return { x: box.x + box.width * fx, y: box.y + box.height * fy }
}

test.describe("report generator: editing the plan with the mouse", () => {
  test.setTimeout(150_000)

  // these tools are commented out in PlanEditor: re-enable with them
  test.skip("entrance, scale and a fixture are drawn and saved; the inspector does not drop a stray marker", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.expectSaved() // the AI centroid pre-fills the plot
    const saved = async () => (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data!.geometry

    // Mark Entrance: one click adds one entrance
    await page.getByRole("button", { name: "Mark Entrance" }).click()
    const entrance = await stagePoint(page, 0.5, 0.7)
    await page.mouse.click(entrance.x, entrance.y)
    await expect.poll(async () => (await saved()).entrances.length).toBe(1)

    // Scale Calibrate: two points 40% of the stage apart, a known length, Apply
    await page.getByRole("button", { name: "Scale Calibrate" }).click()
    const a = await stagePoint(page, 0.3, 0.5)
    const b = await stagePoint(page, 0.7, 0.5)
    await page.mouse.click(a.x, a.y)
    await page.mouse.click(b.x, b.y)
    const length = page.getByPlaceholder(/37/)
    await length.fill("nonsense")
    await page.getByRole("button", { name: "Apply Scale" }).click()
    await expect(page.getByText(/Enter the length between the two points/)).toBeVisible()
    await length.fill("40'")
    await page.getByRole("button", { name: "Apply Scale" }).click()
    await expect.poll(async () => (await saved()).ftPerPx).toBeGreaterThan(0)

    // Items: a point fixture, then the inspector's Delete removes it (and only it)
    await page.getByRole("button", { name: /Items/ }).click()
    const spot = await stagePoint(page, 0.45, 0.4)
    await page.mouse.click(spot.x, spot.y)
    await expect.poll(async () => ((await saved()).items ?? []).length).toBe(1)
    await page.getByRole("button", { name: /Delete Item/ }).click()
    await expect.poll(async () => ((await saved()).items ?? []).length).toBe(0)
    await page.waitForTimeout(1600) // no late autosave brings a marker back
    expect(((await saved()).items ?? []).length).toBe(0)
  })

  test("dragging the plot centre with the mouse moves it, and Reset centroid puts it back", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.expectSaved()
    const geometry = async () => (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data!.geometry
    const centre = async () => (await geometry()).centre as { x: number; y: number }
    const before = await centre()

    // drag the centre marker itself (the plan layer is scaled, so map plan pixels to screen pixels)
    const layer = page.locator("div.cursor-crosshair > div").first()
    const box = (await layer.boundingBox())!
    const scale = box.width / (await layer.evaluate((el) => (el as HTMLElement).offsetWidth))
    const target = await stagePoint(page, 0.3, 0.3)
    await page.mouse.move(box.x + before.x * scale, box.y + before.y * scale)
    await page.mouse.down()
    await page.mouse.move(target.x, target.y, { steps: 5 })
    await page.mouse.up()
    await expect.poll(async () => (await centre()).x).not.toBe(before.x)

    expect((await geometry()).centreMode).toBe("builtup_centroid") // a hand-placed centre stays put when the plot is edited
    await page.getByRole("button", { name: "Centroid", exact: true }).click()
    await expect.poll(async () => (await geometry()).centreMode).toBe("plot_centroid")
  })
})
