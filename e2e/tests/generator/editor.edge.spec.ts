import type { Page } from "@playwright/test"
import { expect, test } from "../../fixtures"
import { EditorStagePage, isInside } from "../../pages/editor-stage.page"
import { WorkspacePage } from "../../pages/workspace.page"
import type { TestUser } from "../../support/factories"

/** A generator in the editor of a one-floor order whose plot the AI already filled, North set to the bottom. */
async function openEditor(factory: typeof import("../../support/factories"), openAs: (u: TestUser) => Promise<Page>) {
  const generator = await factory.createGenerator()
  const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
  const page = await openAs(generator)
  const workspace = new WorkspacePage(page)
  await workspace.open(order.id)
  await workspace.completeFloor()
  await workspace.goTo("1. Geometry & Rooms")
  await workspace.planLoaded()
  const stage = new EditorStagePage(page)
  await expect(workspace.northRotation).toBeVisible()
  await expect.poll(async () => (await stage.chakraBox()).width, { message: "the chakra is drawn" }).toBeGreaterThan(50)
  return { order, page, workspace, stage }
}

test.describe("generator editor: zoom", () => {
  test.setTimeout(150_000)

  test("opens fitted: a sensible zoom, the plan and the whole chakra inside the stage", async ({ factory, openAs }) => {
    const { stage } = await openEditor(factory, openAs)
    const percent = await stage.percent()
    expect(percent).toBeGreaterThanOrEqual(10)
    expect(percent).toBeLessThanOrEqual(120)
    const frame = await stage.stageBox()
    expect(isInside(await stage.box(stage.image), frame), "plan inside the stage").toBe(true)
    expect(isInside(await stage.chakraBox(), frame), "chakra inside the stage").toBe(true)
  })

  const STEPS = [
    ["zooming in once", 1, 0],
    ["zooming in and back out", 2, 2],
    ["zooming out once", 0, 1],
  ] as const
  for (const [name, ins, outs] of STEPS) {
    test(`${name} changes the level by 25% steps and scales the chakra with it`, async ({ factory, openAs }) => {
      const { stage } = await openEditor(factory, openAs)
      const start = await stage.percent()
      const startWidth = (await stage.chakraBox()).width
      for (let i = 0; i < ins; i++) await stage.zoomIn.click()
      for (let i = 0; i < outs; i++) await stage.zoomOut.click()
      const factor = 1.25 ** (ins - outs)
      await expect.poll(() => stage.percent()).toBeCloseTo(start * factor, -0.5)
      await expect.poll(async () => (await stage.chakraBox()).width / startWidth).toBeCloseTo(factor, 1)
    })
  }

  test("zoom stops at 400% going in and at 10% going out", async ({ factory, openAs }) => {
    const { stage } = await openEditor(factory, openAs)
    for (let i = 0; i < 14; i++) await stage.zoomIn.click()
    await expect(stage.zoomLevel).toHaveText("400%")
    await stage.zoomIn.click()
    await expect(stage.zoomLevel).toHaveText("400%")
    for (let i = 0; i < 30; i++) await stage.zoomOut.click()
    await expect(stage.zoomLevel).toHaveText("10%")
    await stage.zoomOut.click()
    await expect(stage.zoomLevel).toHaveText("10%")
  })

  test("zoomed out to the minimum, the whole chakra is still on the stage", async ({ factory, openAs }) => {
    const { stage } = await openEditor(factory, openAs)
    for (let i = 0; i < 30; i++) await stage.zoomOut.click()
    await expect.poll(async () => isInside(await stage.chakraBox(), await stage.stageBox())).toBe(true)
  })

  test("zooming does not change the saved geometry", async ({ factory, openAs, db }) => {
    const { order, stage, workspace } = await openEditor(factory, openAs)
    await workspace.expectSaved()
    const saved = async () => (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data!.geometry
    const before = await saved()
    for (let i = 0; i < 3; i++) await stage.zoomIn.click()
    await stage.page.waitForTimeout(1500)
    expect(await saved()).toEqual(before)
  })
})

test.describe("generator editor: rotating North and the chakra", () => {
  test.setTimeout(150_000)

  // The artwork is a square turned about the plot centre: its bounding box is the same at quarter turns and up to
  // 1.42x larger in between. Whatever the angle, it must stay centred on the plot and the stage must keep its unturned extent.
  const ROTATIONS = [0, 45, 90, 135, 180, 270, 359]
  for (const degrees of ROTATIONS) {
    test(`North at ${degrees}° keeps the chakra centred on the plot and inside the stage`, async ({ factory, openAs, db }) => {
      const { order, stage, workspace } = await openEditor(factory, openAs)
      const before = await stage.chakraBox()
      const frame = await stage.stageBox()
      await workspace.northRotation.fill(String(degrees))
      await expect(workspace.northRotation).toHaveValue(String(degrees))
      await expect.poll(async () => (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data?.geometry.upBearing).toBe((180 - degrees + 360) % 360)
      await expect.poll(async () => (await stage.chakraBox()).width).toBeGreaterThan(before.width * 0.97)
      const after = await stage.chakraBox()
      const quarter = degrees % 90 === 0
      if (quarter) expect(Math.abs(after.width - before.width)).toBeLessThan(before.width * 0.03)
      expect(after.width).toBeLessThan(before.width * 1.45)
      // the artwork's labels are not perfectly symmetric, so the centre of its box may wander a few percent
      const drift = before.width * 0.05
      expect(Math.abs(after.x + after.width / 2 - (before.x + before.width / 2)), "rotation is about the plot centre").toBeLessThan(drift)
      expect(Math.abs(after.y + after.height / 2 - (before.y + before.height / 2))).toBeLessThan(drift)
      // the circle itself (the unturned extent) never leaves the stage
      expect(isInside(before, frame), "unturned extent inside the stage").toBe(true)
    })
  }

  test("the +1° and -1° buttons wrap around zero in both directions", async ({ factory, openAs }) => {
    const { workspace } = await openEditor(factory, openAs)
    await workspace.northRotation.fill("0")
    await workspace.anticlockwise.click()
    await expect(workspace.northRotation).toHaveValue("359")
    await workspace.clockwise.click()
    await expect(workspace.northRotation).toHaveValue("0")
  })

  test("a negative rotation wraps to the same bearing as its positive twin", async ({ factory, openAs, db }) => {
    const { order, workspace, page } = await openEditor(factory, openAs)
    const upBearing = async () => (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data?.geometry.upBearing
    await workspace.northRotation.fill("-90")
    await expect.poll(upBearing).toBe(270) // 180 - (-90)
    await expect(workspace.northRotation).not.toHaveValue("NaN")
    await expect(page.locator("g.chakra-overlay")).toBeVisible()
    await workspace.northRotation.fill("270")
    await expect.poll(upBearing).toBe(270)
  })

  test("rotating while zoomed in leaves the zoom level alone", async ({ factory, openAs }) => {
    const { workspace, stage } = await openEditor(factory, openAs)
    await stage.zoomIn.click()
    await stage.zoomIn.click()
    const level = await stage.percent()
    await workspace.northRotation.fill("123")
    await expect(workspace.northRotation).toHaveValue("123")
    expect(await stage.percent()).toBe(level)
  })
})

test.describe("generator editor: panning", () => {
  test.setTimeout(150_000)

  test("dragging the empty background pans the plan along with the mouse", async ({ factory, openAs }) => {
    const { stage, page } = await openEditor(factory, openAs)
    const frame = await stage.stageBox()
    const before = await stage.box(stage.image)
    const from = { x: frame.x + 6, y: frame.y + 6 } // the corner, away from the plot and its handles
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 40, from.y + 25, { steps: 5 })
    await page.mouse.up()
    const after = await stage.box(stage.image)
    // the first few pixels are the drag threshold, the rest moves the plan one for one
    const dx = after.x - before.x
    const dy = after.y - before.y
    expect(dx).toBeGreaterThan(30)
    expect(dx).toBeLessThanOrEqual(40.5)
    expect(dy).toBeGreaterThan(18)
    expect(dy).toBeLessThanOrEqual(25.5)
  })

  test("a plain click on the background does not move the plan", async ({ factory, openAs }) => {
    const { stage, page } = await openEditor(factory, openAs)
    const frame = await stage.stageBox()
    const before = await stage.box(stage.image)
    await page.mouse.click(frame.x + 6, frame.y + 6)
    const after = await stage.box(stage.image)
    expect(after).toEqual(before)
  })

  test("switching to the next step and back keeps the plan on the stage", async ({ factory, openAs }) => {
    const { workspace, stage } = await openEditor(factory, openAs)
    await workspace.goTo("3. Zones & Balance")
    await workspace.goTo("1. Geometry & Rooms")
    await workspace.planLoaded()
    await expect.poll(async () => (await stage.chakraBox()).width).toBeGreaterThan(50)
    expect(isInside(await stage.box(stage.image), await stage.stageBox())).toBe(true)
  })
})
