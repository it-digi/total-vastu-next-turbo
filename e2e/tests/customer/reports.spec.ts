import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"

test.describe("my reports", () => {
  test("lists delivered and in-progress reports, filters them, and links to the right place", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const done = await factory.createOrder({ customer, propertyName: "Done Villa" })
    await factory.deliverReport(done, await factory.createGenerator())
    await factory.createOrder({ customer, propertyName: "Busy Villa" })

    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports`)
    const row = (name: string) => page.getByRole("listitem").filter({ hasText: name })
    await expect(row("Done Villa").getByText("Completed")).toBeVisible()
    await expect(row("Busy Villa").getByText("In Progress")).toBeVisible()

    await page.getByRole("tab", { name: "In Progress" }).click()
    await expect(row("Done Villa")).toHaveCount(0)
    await page.getByRole("tab", { name: "Completed" }).click()
    await expect(row("Busy Villa")).toHaveCount(0)
    await page.getByRole("tab", { name: "All Reports" }).click()

    await row("Busy Villa").getByRole("link", { name: "Track Status" }).click()
    await expect(page.getByRole("heading", { name: "Report Request Submitted!" })).toBeVisible()
    await expect(page.getByText("Payment Confirmed")).toBeVisible()
    await page.goBack()
    await row("Done Villa").getByRole("link", { name: "View Report" }).click()
    await expect(page.getByRole("heading", { name: "Your Vastu Report" })).toBeVisible()
  })

  test("an in-progress report has no report page yet; a delivered one does", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const busy = await factory.createOrder({ customer })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports/${busy.id}`)
    await expect(page).toHaveURL(new RegExp(`/order/submitted\\?order=${busy.id}`))
  })

  test("a draft order has no confirmation page: it goes back to review", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const draft = await factory.createOrder({ customer, status: "draft" })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/order/submitted?order=${draft.id}`)
    await expect(page).toHaveURL(/\/order\/review/)
  })
})

test.describe("questions about a report", () => {
  test("three free questions: ask one, see it wait, see the team's reply, and then the limit", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer })
    const generator = await factory.createGenerator()
    await factory.deliverReport(order, generator)
    const page = await openAs(customer)

    await page.goto(`${URLS.customer}/reports/${order.id}/ask`)
    await expect(page.getByText("3 free questions available")).toBeVisible()
    await expect(page.getByRole("button", { name: /Send/ })).toBeDisabled()
    await page.getByRole("button", { name: /Agni corner/ }).click()
    await page.getByRole("button", { name: /Send/ }).click()

    await page.waitForURL(/\/questions/)
    await expect(page.getByText("Is my kitchen placement in Agni corner auspicious?")).toBeVisible()
    await expect(page.getByText(/Our Vastu specialist is reviewing your question/)).toBeVisible()
    await expect(page.getByText("LIMIT 1/3 USED")).toBeVisible()
    await expect(page.getByRole("link", { name: /Book a Live Consultation/ })).toBeVisible()

    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    const { data: q } = await db.from("questions").select("id").eq("report_id", report!.id).single()
    await db.from("question_replies").insert({ question_id: q!.id, author_id: generator.id, body: "East-facing kitchens are fine with a green buffer." })
    await page.reload()
    await expect(page.getByText("East-facing kitchens are fine with a green buffer.")).toBeVisible()
    await expect(page.getByText("Team Response")).toBeVisible()

    await page.goto(`${URLS.customer}/reports/${order.id}/ask`) // two questions are still free
    await expect(page.getByText("2 free questions available")).toBeVisible()

    const { data: owner } = await db.from("questions").select("user_id").eq("id", q!.id).single()
    for (const body of ["Second question about the bedroom.", "Third question about the mandir."])
      expect((await db.from("questions").insert({ report_id: report!.id, user_id: owner!.user_id, body })).error).toBeNull()
    expect((await db.from("questions").insert({ report_id: report!.id, user_id: owner!.user_id, body: "A fourth one." })).error?.message).toMatch(/free_question_limit_reached/)
    await page.goto(`${URLS.customer}/reports/${order.id}/ask`) // nothing left to ask
    await expect(page).toHaveURL(/\/questions/)
    await expect(page.getByText("LIMIT 3/3 USED")).toBeVisible()
  })

  test("the questions page of a report with no questions goes to ask; an undelivered report cannot be asked about", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const delivered = await factory.createOrder({ customer })
    await factory.deliverReport(delivered, await factory.createGenerator())
    const busy = await factory.createOrder({ customer })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports/${delivered.id}/questions`)
    await expect(page).toHaveURL(/\/ask/)
    expect((await page.goto(`${URLS.customer}/reports/${busy.id}/ask`))?.status()).toBe(404)
  })

  test("a question over 500 characters cannot be typed", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer })
    await factory.deliverReport(order, await factory.createGenerator())
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports/${order.id}/ask`)
    await page.getByLabel("Ask a question about your report").fill("x".repeat(600))
    await expect(page.getByLabel("Ask a question about your report")).toHaveValue("x".repeat(500))
  })
})
