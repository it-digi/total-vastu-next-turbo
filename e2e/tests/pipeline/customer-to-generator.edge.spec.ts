import { expect, test } from "../../fixtures/edge"
import { GeneratorQueuePage } from "../../pages/generator-queue.page"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { ReviewPaymentPage } from "../../pages/review-payment.page"
import { WorkspacePage } from "../../pages/workspace.page"
import { URLS } from "../../support/env"
import { HOUSE_PLAN_PDF } from "../../support/files"

/** The customer orders through the browser: details, `plans` floor plans, optional typed compass, then Pay. Returns the order id. */
async function orderThroughTheUi(
  page: import("@playwright/test").Page,
  db: Parameters<Parameters<typeof test>[2]>[0]["db"],
  userId: string,
  name: string,
  plans = 1,
) {
  const wizard = new OrderWizardPage(page)
  await wizard.begin(name)
  for (let i = 0; i < plans; i++) {
    await wizard.uploadFloorPlan(HOUSE_PLAN_PDF)
    await expect(page.getByText("Upload Successful")).toHaveCount(i + 1)
  }
  await wizard.toReview.click()
  const review = new ReviewPaymentPage(page)
  await expect(review.pay).toBeEnabled()
  await review.pay.click()
  await page.waitForURL(/\/order\/submitted/)
  return (await db.from("orders").select("id").eq("user_id", userId).single()).data!.id as string
}

test.describe("customer pays, generator picks it up", () => {
  test.setTimeout(150_000)

  test("an order paid in the browser shows up in the generator queue with its floor plans", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const generator = await factory.createGenerator()
    const name = factory.unique("Pipeline Villa")
    const orderId = await orderThroughTheUi(await openAs(customer), db, customer.id, name, 2)

    const gen = await openAs(generator)
    const queue = new GeneratorQueuePage(gen)
    await queue.open()
    await expect(queue.taskCard(name)).toBeVisible()
    await queue.claim(name)
    const workspace = new WorkspacePage(gen)
    await workspace.planLoaded()
    const panel = await workspace.openCustomerPanel()
    await expect(panel.getByRole("link", { name: /^Floor \d$/ })).toHaveCount(2)
    expect((await db.from("orders").select("status").eq("id", orderId).single()).data?.status).toBe("data_verification")
  })

  test("a plan removed before paying never reaches the generator", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const generator = await factory.createGenerator()
    const name = factory.unique("Trimmed Villa")
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.begin(name)
    await wizard.uploadFloorPlan({ name: "wrong-plan.png", mimeType: "image/png", buffer: Buffer.alloc(120, 1) })
    await expect(page.getByText("wrong-plan.png")).toBeVisible()
    await wizard.removePlan("wrong-plan.png")
    await wizard.uploadFloorPlan(HOUSE_PLAN_PDF)
    await expect(page.getByText("house-plan.pdf")).toBeVisible()
    await wizard.toReview.click()
    await new ReviewPaymentPage(page).pay.click()
    await page.waitForURL(/\/order\/submitted/)
    const { data: order } = await db.from("orders").select("id").eq("user_id", customer.id).single()
    expect((await db.from("order_files").select("file_name").eq("order_id", order!.id)).data).toEqual([{ file_name: "house-plan.pdf" }])

    const gen = await openAs(generator)
    await new GeneratorQueuePage(gen).open()
    await new GeneratorQueuePage(gen).claim(name)
    const workspace = new WorkspacePage(gen)
    await workspace.planLoaded()
    await expect((await workspace.openCustomerPanel()).getByRole("link", { name: /^Floor \d$/ })).toHaveCount(1)
  })

  test("a draft that was never paid is not in the generator queue", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const name = factory.unique("Unpaid Villa")
    await factory.createOrder({ customer, status: "draft", propertyName: name })
    const gen = await openAs(await factory.createGenerator())
    const queue = new GeneratorQueuePage(gen)
    await queue.open()
    await expect(gen.getByRole("heading").first()).toBeVisible()
    await expect(queue.taskCard(name)).toHaveCount(0)
  })

  test("the customer's status page moves on, without a reload, when the generator claims the order", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ customer })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/order/submitted?order=${order.id}`)
    const dataVerification = page.getByRole("listitem").filter({ hasText: "Data Verification" })
    await expect(dataVerification.getByText("In progress")).toBeVisible()
    await page.waitForTimeout(2500) // realtime subscribes after hydration

    const gen = await openAs(generator)
    const queue = new GeneratorQueuePage(gen)
    await queue.open()
    await queue.claim(order.propertyName)
    await expect(page.getByRole("listitem").filter({ hasText: "Report Preparation" }).getByText("In progress")).toBeVisible({ timeout: 25_000 })
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("data_verification")
  })

  test("a compass direction added after the order was claimed reaches the generator's panel", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ customer, compass: { entrance: [180, "S"] } })
    const gen = await openAs(generator)
    const queue = new GeneratorQueuePage(gen)
    await queue.open()
    await queue.claim(order.propertyName)
    const workspace = new WorkspacePage(gen)
    await workspace.planLoaded()
    await expect(await workspace.openCustomerPanel()).toContainText(/Entrance\s*180° S/)

    const page = await openAs(customer) // order is now in data verification: the compass can still be completed
    const wizard = new OrderWizardPage(page)
    await page.goto(`${URLS.customer}/reports/${order.id}/compass`)
    await wizard.typeCompass("Center", "56")
    await wizard.saveCompass()
    await expect(page.getByText("56° ENE").or(page.getByText("56° NE"))).toBeVisible()

    await gen.reload()
    await workspace.planLoaded()
    await expect(await workspace.openCustomerPanel()).toContainText(/Center \(Reference\)\s*56°/)
  })

  test("once the order is delivered the customer can no longer change compass or location, and can download the PDF", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer })
    await factory.deliverReport(order, await factory.createGenerator())
    const page = await openAs(customer)
    for (const sub of ["compass", "location"]) {
      await page.goto(`${URLS.customer}/reports/${order.id}/${sub}`)
      await expect(page, sub).toHaveURL(/\/order\/submitted/)
    }
    await page.goto(`${URLS.customer}/reports`)
    await expect(page.getByRole("link", { name: "Add Compass" })).toHaveCount(0)
    await expect(page.getByRole("link", { name: "Add Location" })).toHaveCount(0)
    const pdf = await page.request.get(`${URLS.customer}/reports/${order.id}/download`)
    expect(pdf.status()).toBe(200)
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("delivered")
  })

  test("a customer cannot see another customer's order in the generator's customer panel by id guessing", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    const stranger = await openAs(await factory.createUser())
    const res = await stranger.goto(`${URLS.generator}/tasks/${order.id}`)
    expect([403, 404, 200]).toContain(res?.status())
    await expect(stranger.getByText(order.propertyName)).toHaveCount(0)
  })
})
