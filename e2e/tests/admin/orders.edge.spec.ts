import { expect, test } from "../../fixtures"
import { AdminOrderPage } from "../../pages/admin-order.page"
import { URLS } from "../../support/env"
import { unique } from "../../support/factories"

test.describe("admin orders: assignment", () => {
  test("an order can be reassigned to another generator, leaving exactly one assignment", async ({ factory, openAs, db }) => {
    const [first, second] = [await factory.createGenerator(), await factory.createGenerator()]
    const order = await factory.createOrder({ status: "data_verification", generator: first })
    const page = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(page)
    await view.open(order.id)
    await expect(view.generator).toHaveValue(first.id)
    await view.generator.selectOption({ label: second.name })
    await view.reassign.click()
    await expect(view.status).toHaveText("Assigned.")
    expect((await db.from("order_assignments").select("user_id, role").eq("order_id", order.id)).data).toEqual([{ user_id: second.id, role: "report_generator" }])
  })

  test("the new assignee finds the order in their queue and the old one no longer does", async ({ factory, openAs }) => {
    const [first, second] = [await factory.createGenerator(), await factory.createGenerator()]
    const name = unique("Reassigned Villa")
    const order = await factory.createOrder({ propertyName: name, status: "data_verification", generator: first })
    const admin = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(admin)
    await view.open(order.id)
    await view.generator.selectOption({ label: second.name })
    await view.reassign.click()
    await expect(view.status).toHaveText("Assigned.")

    const mine = await openAs(second)
    await mine.goto(URLS.generator)
    await expect(mine.locator("li", { hasText: name }).getByRole("link", { name: /Continue/ })).toBeVisible()
    expect((await mine.goto(`${URLS.generator}/tasks/${order.id}`))?.status()).toBe(200)
    const theirs = await openAs(first)
    expect((await theirs.goto(`${URLS.generator}/tasks/${order.id}`))?.status()).toBe(404)
  })

  test("Assign needs someone chosen: the form does not submit with the placeholder selected", async ({ factory, openAs, db }) => {
    await factory.createGenerator()
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(page)
    await view.open(order.id)
    await expect(view.generator).toHaveValue("")
    await view.assign.click()
    await expect(view.status).toHaveCount(0)
    expect((await db.from("order_assignments").select("id").eq("order_id", order.id)).data).toEqual([])
  })

  test("a user who lost the generator role is no longer offered in the list", async ({ factory, openAs, db }) => {
    const gone = await factory.createGenerator()
    await db.from("user_roles").delete().eq("user_id", gone.id).eq("role", "report_generator")
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(page)
    await view.open(order.id)
    await expect(view.generator.locator("option", { hasText: gone.name })).toHaveCount(0)
  })

  test("a generator can still claim an order an admin has not assigned", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(page)
    await view.open(order.id)
    await expect(page.getByText("Unassigned: any generator can also claim it from their queue.")).toBeVisible()
  })
})

test.describe("admin orders: status", () => {
  test("cancelling a paid order records the note and removes it from every generator's queue", async ({ factory, openAs, db }) => {
    const name = unique("Cancelled Villa")
    const order = await factory.createOrder({ propertyName: name })
    const admin = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(admin)
    await view.open(order.id)
    await view.nextStatus.selectOption({ label: "Cancelled" })
    await view.note.fill("Customer asked to cancel")
    await view.updateStatus.click()
    await expect(admin.getByText("No admin action is available in this state.")).toBeVisible() // the form is gone: nothing more to do
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("cancelled")
    expect((await db.from("order_events").select("note").eq("order_id", order.id).eq("status", "cancelled")).data).toEqual([{ note: "Customer asked to cancel" }])

    const generator = await openAs(await factory.createGenerator())
    await generator.goto(URLS.generator)
    await expect(generator.getByRole("heading", { name: "Tasks" })).toBeVisible()
    await expect(generator.locator("li", { hasText: name })).toHaveCount(0)
  })

  test("a cancelled order offers no further admin action", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder()
    await db.from("orders").update({ status: "cancelled" }).eq("id", order.id)
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/orders/${order.id}`)
    await expect(page.getByText("No admin action is available in this state.")).toBeVisible()
  })

  test("the status list only offers moves the status machine allows from the current state", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder()
    await factory.deliverReport(order, generator) // delivered: only a refund is possible
    const page = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(page)
    await view.open(order.id)
    const options = await view.nextStatus.locator("option:not([disabled])").allTextContents()
    expect(options).toEqual(["Refunded"])
  })

  test("a refund move on a paid order is recorded in the timeline", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(page)
    await view.open(order.id)
    await view.nextStatus.selectOption({ label: "Refunded" })
    await view.updateStatus.click()
    await expect(page.getByRole("listitem").filter({ hasText: "Refunded" })).toBeVisible()
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("refunded")
  })

  test("a status change needs a target: the placeholder cannot be submitted", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    const view = new AdminOrderPage(page)
    await view.open(order.id)
    await view.updateStatus.click()
    await expect(view.status).toHaveCount(0)
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("paid")
  })
})

test.describe("admin orders: list and pages", () => {
  test("a status chip filters the list to that status", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const paid = await factory.createOrder()
    const delivered = await factory.createOrder()
    await factory.deliverReport(delivered, generator)
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/?status=paid`)
    await expect(page.getByRole("link", { name: paid.orderNumber })).toBeVisible()
    await expect(page.getByRole("link", { name: delivered.orderNumber })).toHaveCount(0)
    await page.goto(`${URLS.admin}/?status=delivered`)
    await expect(page.getByRole("link", { name: delivered.orderNumber })).toBeVisible()
    await expect(page.getByRole("link", { name: paid.orderNumber })).toHaveCount(0)
  })

  test("an unknown status filter shows the whole list instead of failing", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/?status=nonsense`)
    await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible()
    await expect(page.getByRole("link", { name: order.orderNumber })).toBeVisible()
  })

  test("a draft order is not listed", async ({ factory, openAs }) => {
    const draft = await factory.createOrder({ status: "draft" })
    const page = await openAs(await factory.createAdmin())
    await page.goto(URLS.admin)
    await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible()
    await expect(page.getByRole("link", { name: draft.orderNumber })).toHaveCount(0)
  })

  test("the staff column shows whether a generator is on the order", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const taken = await factory.createOrder({ status: "data_verification", generator })
    const free = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    await page.goto(URLS.admin)
    await expect(page.locator("tr", { hasText: taken.orderNumber })).toContainText("Generator ✓")
    await expect(page.locator("tr", { hasText: free.orderNumber })).toContainText("Generator —")
  })

  for (const [label, id] of [["a malformed id", "not-a-uuid"], ["an unknown id", "00000000-0000-4000-8000-000000000000"]] as const) {
    test(`${label} on the order page is a 404`, async ({ factory, openAs }) => {
      const page = await openAs(await factory.createAdmin())
      expect((await page.goto(`${URLS.admin}/orders/${id}`))?.status()).toBe(404)
    })
  }

  test("an order page shows the customer's uploads and the property", async ({ factory, openAs }) => {
    const order = await factory.createOrder({ plans: ["pdf", "png"] })
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/orders/${order.id}`)
    await expect(page.getByText("floor-1.pdf")).toBeVisible()
    await expect(page.getByText("floor-2.png")).toBeVisible()
    await expect(page.getByText(new RegExp(`${order.propertyName}, Jaipur`))).toBeVisible()
  })
})
