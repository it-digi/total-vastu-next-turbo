import { expect, test } from "../../fixtures"
import { GeneratorQueuePage } from "../../pages/generator-queue.page"
import { WorkspacePage } from "../../pages/workspace.page"

/**
 * Orientation convention (user-confirmed): the editor shows "North rotation". 0 = North at the bottom of the plan,
 * growing clockwise. The engine stores `upBearing` = compass bearing of the plan's top = norm(180 - rotation).
 */
test.describe("report generator: plan orientation from the customer's compass", () => {
  test.setTimeout(150_000)

  test("the centre reading (56° NE) turns North 56° clockwise from the bottom; the editor controls follow that scale", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, compass: { center: [56, "NE"] } })
    const workspace = new WorkspacePage(await openAs(generator))
    const upBearing = async () => {
      await workspace.expectSaved()
      return (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data?.geometry.upBearing
    }

    await workspace.open(order.id)
    await workspace.markPresetRoomsAndConfirmPlot()
    await workspace.goTo("3. Zones & Balance")
    await workspace.applyCustomerCompass.click()
    await workspace.goTo("1. Geometry & Rooms")
    await expect(workspace.northRotation).toHaveValue("56")
    expect(await upBearing()).toBe(124) // 180 - 56

    await workspace.clockwise.click()
    await expect(workspace.northRotation).toHaveValue("57")
    await expect.poll(upBearing).toBe(123)

    await workspace.anticlockwise.click()
    await expect(workspace.northRotation).toHaveValue("56")
    await expect.poll(upBearing).toBe(124)

    await workspace.page.getByRole("button", { name: /Center \(56°\)/ }).click() // the editor's own shortcut agrees
    await expect.poll(upBearing).toBe(124)

    await workspace.northAtBottom.click()
    await expect(workspace.northRotation).toHaveValue("0")
    await expect.poll(upBearing).toBe(180)

    await workspace.northRotation.fill("725") // wraps to 5
    await expect.poll(upBearing).toBe(175)
    await workspace.northRotation.fill("") // blank is 0, never NaN
    await expect.poll(upBearing).toBe(180)
  })

  test("an old order (compass photos, no readings) shows the photos and offers no compass shortcut", async ({ factory, openAs, ai }) => {
    await ai.setCentroid("zero-size")
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ legacyPhotos: true })
    const page = await openAs(generator)
    await new GeneratorQueuePage(page).open()
    await new GeneratorQueuePage(page).claim(order.propertyName)
    const workspace = new WorkspacePage(page)
    await workspace.planLoaded()

    const panel = await workspace.openCustomerPanel()
    await expect(panel.locator("img")).toHaveCount(3)
    await expect(panel).not.toContainText("Center (Reference)")
    await panel.getByRole("button", { name: "Close" }).click()

    await workspace.goTo("3. Zones & Balance")
    await expect(workspace.orientationRequired).toBeVisible()
    await expect(workspace.applyCustomerCompass).toHaveCount(0)
  })
})
