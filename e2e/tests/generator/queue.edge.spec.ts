import { expect, test } from "../../fixtures"
import { GeneratorQueuePage } from "../../pages/generator-queue.page"
import { URLS } from "../../support/env"
import { unique } from "../../support/factories"
import { setStatus } from "../../support/generator-edge"

test.describe("generator queue: what each status looks like", () => {
  const CASES = [
    { status: "paid", mine: false, pill: "Ready to start", action: /Claim/, role: "button" },
    { status: "data_verification", mine: true, pill: "Verifying data", action: /Continue/, role: "link" },
    { status: "report_preparation", mine: true, pill: "Preparing report", action: /Continue/, role: "link" },
    { status: "delivered", mine: true, pill: "Delivered", action: /View/, role: "link" },
  ] as const
  for (const c of CASES) {
    test(`a ${c.status} order${c.mine ? " of mine" : " nobody has claimed"} shows "${c.pill}" and a ${c.action.source} action`, async ({ factory, openAs }) => {
      const generator = await factory.createGenerator()
      const name = unique("Status Villa")
      const order = await factory.createOrder({ propertyName: name, ...(c.mine && c.status !== "delivered" ? { status: "data_verification" as const, generator } : {}) })
      if (c.status === "report_preparation") await setStatus(order, "report_preparation")
      if (c.status === "delivered") await factory.deliverReport(order, generator)
      const page = await openAs(generator)
      const queue = new GeneratorQueuePage(page)
      await queue.open()
      const card = queue.taskCard(name)
      await expect(card.getByText(c.pill, { exact: true })).toBeVisible()
      await expect(card.getByRole(c.role, { name: c.action })).toBeVisible()
      await expect(card.getByRole(c.role === "link" ? "button" : "link", { name: c.action })).toHaveCount(0)
    })
  }

  // BUG: apps/report-generator/lib/tasks.ts:11 STATUS_LABEL has no `in_review` entry, so the card (task-list.tsx) and the
  // workspace header print the raw enum "in_review". Fix: add `in_review: "In review"` to STATUS_LABEL.
  test.fixme("an in_review order of mine shows a readable status, not the raw enum", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const name = unique("Review Villa")
    const order = await factory.createOrder({ propertyName: name, status: "data_verification", generator })
    await setStatus(order, "in_review")
    const page = await openAs(generator)
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await expect(queue.taskCard(name)).not.toContainText("in_review")
    await expect(queue.taskCard(name).getByText("In review", { exact: true })).toBeVisible()
  })

  test("a draft order is not in the queue", async ({ factory, openAs }) => {
    const name = unique("Draft Villa")
    await factory.createOrder({ propertyName: name, status: "draft" })
    const page = await openAs(await factory.createGenerator())
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
    await expect(queue.taskCard(name)).toHaveCount(0)
  })

  test("an order another generator is working on is not in my queue, and its task URL is 404", async ({ factory, openAs }) => {
    const other = await factory.createGenerator()
    const name = unique("Taken Villa")
    const order = await factory.createOrder({ propertyName: name, status: "data_verification", generator: other })
    const page = await openAs(await factory.createGenerator())
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
    await expect(queue.taskCard(name)).toHaveCount(0)
    expect((await page.goto(`${URLS.generator}/tasks/${order.id}`))?.status()).toBe(404)
  })

  test("another generator's delivered report is not readable either", async ({ factory, openAs }) => {
    const other = await factory.createGenerator()
    const order = await factory.createOrder()
    await factory.deliverReport(order, other)
    const page = await openAs(await factory.createGenerator())
    expect((await page.goto(`${URLS.generator}/tasks/${order.id}`))?.status()).toBe(404)
  })

  test("a new generator sees empty In progress and Delivered tabs with zero counts", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createGenerator())
    await new GeneratorQueuePage(page).open()
    await expect(page.getByRole("tab", { name: /In progress\s*0/ })).toBeVisible()
    await expect(page.getByRole("tab", { name: /Delivered\s*0/ })).toBeVisible()
    await page.getByRole("tab", { name: /In progress/ }).click()
    await expect(page.getByText("No tasks here yet.")).toBeVisible()
  })

  test("the tab counts follow my own orders", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    await factory.createOrder({ status: "data_verification", generator })
    await factory.createOrder({ status: "data_verification", generator })
    await factory.deliverReport(await factory.createOrder(), generator)
    const page = await openAs(generator)
    await new GeneratorQueuePage(page).open()
    await expect(page.getByRole("tab", { name: /In progress\s*2/ })).toBeVisible()
    await expect(page.getByRole("tab", { name: /Delivered\s*1/ })).toBeVisible()
    await expect(page.getByRole("tab", { name: /^All tasks/ })).toContainText(/\d+/)
  })

  test("the card shows the floor-plan count and where the property is", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const name = unique("Two Floor Villa")
    await factory.createOrder({ propertyName: name, status: "data_verification", generator, plans: ["pdf", "png"] })
    const single = unique("One Floor Villa")
    await factory.createOrder({ propertyName: single, status: "data_verification", generator })
    const page = await openAs(generator)
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await expect(queue.taskCard(name)).toContainText("2 floor plans")
    await expect(queue.taskCard(name)).toContainText("Malviya Nagar")
    await expect(queue.taskCard(single)).toContainText("1 floor plan")
    await expect(queue.taskCard(single)).not.toContainText("1 floor plans")
  })

  test("after claiming, the order moves to In progress and offers Continue instead of Claim", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const name = unique("Claim Villa")
    const order = await factory.createOrder({ propertyName: name })
    const page = await openAs(generator)
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await queue.claim(name)
    await queue.open()
    await expect(queue.taskCard(name).getByRole("link", { name: /Continue/ })).toBeVisible()
    await expect(queue.taskCard(name).getByRole("button", { name: /Claim/ })).toHaveCount(0)
    await page.getByRole("tab", { name: /Available/ }).click()
    await expect(queue.taskCard(name)).toHaveCount(0)
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("data_verification")
  })

  test("an order that is claimed after the page loaded cannot be claimed again by a second tab of the same generator", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const name = unique("Twice Villa")
    const order = await factory.createOrder({ propertyName: name })
    const page = await openAs(generator)
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await queue.claim(name)
    await page.goto(URLS.generator)
    await expect(queue.taskCard(name).getByRole("button", { name: /Claim/ })).toHaveCount(0)
    expect((await db.from("order_assignments").select("user_id").eq("order_id", order.id)).data).toEqual([{ user_id: generator.id }])
  })

  test("the unknown-order claim error is shown on the queue and does not leave it broken", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createGenerator())
    await page.goto(`${URLS.generator}/?error=${encodeURIComponent("Another report generator already took this order.")}`)
    await expect(page.getByRole("alert")).toHaveText("Another report generator already took this order.")
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
  })
})
