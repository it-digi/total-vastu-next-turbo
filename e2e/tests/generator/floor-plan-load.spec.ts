import { expect, test } from "../../fixtures"
import { WorkspacePage } from "../../pages/workspace.page"

test("an unreadable floor plan shows an error with a way back, not a spinner", async ({ factory, openAs }) => {
  const generator = await factory.createGenerator()
  const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
  await factory.overwritePlan(order, 0, Buffer.from("this is not an image"), "image/png")

  const page = await openAs(generator)
  const workspace = new WorkspacePage(page)
  await workspace.open(order.id)
  await expect(page.getByText("The source image could not be decoded.")).toBeVisible()
  await page.getByText("Back to tasks", { exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
})
