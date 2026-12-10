import { expect, test } from "../../fixtures"
import { WorkspacePage, type Step } from "../../pages/workspace.page"
import { setStatus } from "../../support/generator-edge"

const STEPS: Step[] = ["1. Geometry & Rooms", "2. Maps & Orientation", "3. Zones & Balance", "4. Review & Remedies", "5. Report"]

test.describe("generator workspace: report steps", () => {
  test.setTimeout(150_000)

  test("each step marks itself current and the others not", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.completeFloor()
    for (const step of STEPS) {
      await workspace.goTo(step)
      await expect(workspace.step(step)).toHaveAttribute("aria-current", "step")
      for (const other of STEPS.filter((s) => s !== step)) await expect(workspace.step(other)).not.toHaveAttribute("aria-current", "step")
    }
  })

  test("the workspace opens on the geometry step", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const workspace = new WorkspacePage(await openAs(generator))
    await workspace.open(order.id)
    await expect(workspace.step("1. Geometry & Rooms")).toHaveAttribute("aria-current", "step")
  })

  test("without an orientation the analysis step asks for one and offers the customer's compass when there is one", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, compass: { center: [56, "NE"] } })
    const workspace = new WorkspacePage(await openAs(generator))
    await workspace.open(order.id)
    await workspace.confirmPlot()
    await workspace.goTo("3. Zones & Balance")
    await expect(workspace.orientationRequired).toBeVisible()
    await expect(workspace.applyCustomerCompass).toBeVisible()
    await workspace.applyCustomerCompass.click()
    await expect(workspace.orientationRequired).toHaveCount(0)
    await expect(workspace.page.getByText("Total area")).toBeVisible()
  })

  test("the report preview is reachable and carries the property name once the floor is complete", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.completeFloor()
    await workspace.goTo("5. Report")
    await expect(page.getByText(order.propertyName).first()).toBeVisible()
    await expect(page.getByText("PLACEHOLDER")).toHaveCount(0)
  })

  test("the customer panel opens and closes without leaving the step", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, compass: { entrance: [90, "E"] } })
    const workspace = new WorkspacePage(await openAs(generator))
    await workspace.open(order.id)
    const panel = await workspace.openCustomerPanel()
    await expect(panel).toContainText(order.customer.name)
    await expect(panel).toContainText(/Entrance\s*90° E/)
    await panel.getByRole("button", { name: "Close" }).click()
    await expect(panel).toBeHidden()
    await expect(workspace.step("1. Geometry & Rooms")).toHaveAttribute("aria-current", "step")
  })

  test("the customer panel never shows the customer's phone number", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const workspace = new WorkspacePage(await openAs(generator))
    await workspace.open(order.id)
    const panel = await workspace.openCustomerPanel()
    await expect(panel).not.toContainText(order.customer.phone)
    await expect(panel).not.toContainText(order.customer.email)
  })

  test("a floor-plan switch is offered only when the order has more than one", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const single = await factory.createOrder({ status: "data_verification", generator })
    const multi = await factory.createOrder({ status: "data_verification", generator, plans: ["png", "png"] })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(single.id)
    await expect(workspace.header.getByRole("button", { name: /^Floor \d/ })).toHaveCount(0)
    await workspace.open(multi.id)
    await expect(workspace.header.getByRole("button", { name: "Floor 1" })).toBeVisible()
    await expect(workspace.header.getByRole("button", { name: "Floor 2" })).toBeVisible()
  })

  test("an order moved to review while the page is open locks the editor on the next load", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await setStatus(order, "in_review")
    await page.reload()
    await workspace.goTo("1. Geometry & Rooms")
    await expect(page.getByRole("heading", { name: "Editing is locked" })).toBeVisible()
    await expect(page.getByText("This order is not open for editing.")).toBeVisible()
  })
})
