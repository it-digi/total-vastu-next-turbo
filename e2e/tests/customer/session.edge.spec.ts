import { randomUUID } from "node:crypto"
import { expect, test } from "../../fixtures/edge"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { ReviewPaymentPage } from "../../pages/review-payment.page"
import { AskQuestionPage } from "../../pages/ask-question.page"
import { SignInPage } from "../../pages/sign-in.page"
import { URLS } from "../../support/env"

type Ctx = { orderId: string; slug: string; booking: string }
const PROTECTED: [string, (c: Ctx) => string][] = [
  ["/order/property-type", () => "/order/property-type"],
  ["/order/property-details", () => "/order/property-details"],
  ["/order/floor-plan", () => "/order/floor-plan"],
  ["/order/review", () => "/order/review"],
  ["/order/submitted", (c) => `/order/submitted?order=${c.orderId}`],
  ["/account", () => "/account"],
  ["/reports", () => "/reports"],
  ["/reports/:id", (c) => `/reports/${c.orderId}`],
  ["/reports/:id/ask", (c) => `/reports/${c.orderId}/ask`],
  ["/reports/:id/questions", (c) => `/reports/${c.orderId}/questions`],
  ["/reports/:id/compass", (c) => `/reports/${c.orderId}/compass`],
  ["/reports/:id/location", (c) => `/reports/${c.orderId}/location`],
  ["/reports/:id/invoice", (c) => `/reports/${c.orderId}/invoice`],
  ["/consultants/:slug/schedule", (c) => `/consultants/${c.slug}/schedule`],
  ["/consultants/:slug/review", (c) => `/consultants/${c.slug}/review?booking=${c.booking}`],
  ["/consultants/:slug/confirmed", (c) => `/consultants/${c.slug}/confirmed?booking=${c.booking}`],
]

test.describe("a session that has ended: every protected page asks for sign-in and remembers where it was", () => {
  for (const [label, build] of PROTECTED) {
    test(`${label} (cookies cleared)`, async ({ factory, openAs }) => {
      const order = await factory.createOrder()
      const page = await openAs(order.customer)
      const path = build({ orderId: order.id, slug: "meera-sharma", booking: randomUUID() })
      await page.goto(`${URLS.customer}/reports`) // signed in and working ...
      await expect(page.getByRole("heading", { name: "My Reports" })).toBeVisible()
      await page.context().clearCookies() // ... until the session ends
      await page.goto(`${URLS.customer}${path}`)
      await expect(page, path).toHaveURL(`${URLS.customer}/sign-in?next=${encodeURIComponent(path)}`)
      await expect(page.getByRole("heading", { name: "Sign in with your phone" })).toBeVisible()
    })
  }

  const GARBAGE = ["not-a-jwt", "base64-" + Buffer.from("{}").toString("base64url"), "base64-" + Buffer.from(JSON.stringify({ access_token: "x.y.z", refresh_token: "nope", expires_at: 1, user: {} })).toString("base64url")]
  for (const [n, value] of GARBAGE.entries()) {
    test(`a damaged session cookie (#${n + 1}) is treated as signed out, not as an error page`, async ({ factory, openAs }) => {
      const customer = await factory.createUser()
      const page = await openAs(customer)
      const cookies = await page.context().cookies()
      await page.context().clearCookies()
      await page.context().addCookies(cookies.map((c) => ({ ...c, value })))
      const res = await page.goto(`${URLS.customer}/reports`)
      expect(res?.status()).toBeLessThan(500)
      await expect(page).toHaveURL(/\/sign-in\?next=%2Freports/)
    })
  }

  test("the public pages still open without a session", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    await page.context().clearCookies()
    for (const path of ["/", "/consultants", "/sign-in"]) {
      expect((await page.goto(`${URLS.customer}${path}`))?.status(), path).toBe(200)
    }
  })
})

test.describe("a session that ends while the page is open", () => {
  test("Pay goes to sign-in and brings the customer back to review, nothing is charged", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer, status: "draft" })
    const page = await openAs(customer)
    const review = new ReviewPaymentPage(page)
    await review.open()
    await expect(review.pay).toBeEnabled()
    await page.context().clearCookies()
    await review.pay.click()
    await expect(page).toHaveURL(/\/sign-in\?next=%2Forder%2Freview/)
    expect((await db.from("payments").select("id").eq("order_id", order.id)).data).toEqual([])
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("draft")
  })

  test("applying a coupon goes to sign-in", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, status: "draft" })
    const page = await openAs(customer)
    const review = new ReviewPaymentPage(page)
    await review.open()
    await expect(review.pay).toBeEnabled()
    await page.context().clearCookies()
    await review.applyCoupon("WELCOME10")
    await expect(page).toHaveURL(/\/sign-in\?next=%2Forder%2Freview/)
  })

  test("sending a question goes to sign-in and the question is not stored", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder()
    await factory.deliverReport(order, await factory.createGenerator())
    const page = await openAs(order.customer)
    const ask = new AskQuestionPage(page)
    await ask.open(order.id)
    await ask.text.fill("Will this be lost?")
    await page.context().clearCookies()
    await ask.send.click()
    await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=%2Freports%2F${order.id}%2Fask`))
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    expect((await db.from("questions").select("id").eq("report_id", report!.id)).data).toEqual([])
  })

  test("saving the location goes to sign-in", async ({ factory, openAs }) => {
    const order = await factory.createOrder({ status: "paid" })
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports/${order.id}/location`)
    await page.getByLabel("Google Maps link").fill("https://maps.app.goo.gl/e2e")
    await page.context().clearCookies()
    await page.getByRole("button", { name: "Save location" }).click()
    await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=%2Freports%2F${order.id}%2Flocation`))
  })

  test("saving typed compass directions goes to sign-in", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, status: "draft" })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await page.goto(`${URLS.customer}/order/floor-plan`)
    await expect(wizard.toReview).toBeEnabled()
    await wizard.typeCompass("Entrance", "120")
    await page.context().clearCookies()
    await wizard.saveCompass()
    await expect(page).toHaveURL(/\/sign-in\?next=%2Forder%2Ffloor-plan/)
  })

  test("deleting the account goes to sign-in and the account stays", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/account`)
    await page.getByLabel("Type DELETE to confirm").fill("DELETE")
    await page.context().clearCookies()
    await page.getByRole("button", { name: "Delete my account" }).click()
    await expect(page).toHaveURL(/\/sign-in/)
    expect((await db.from("profiles").select("phone").eq("id", customer.id).single()).data?.phone).toBe(`91${customer.phone}`)
  })

  test("after signing in again the customer lands on the page they were on", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    await factory.deliverReport(order, await factory.createGenerator())
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports/${order.id}/ask`)
    await page.context().clearCookies()
    await page.goto(`${URLS.customer}/reports/${order.id}/ask`)
    await expect(page).toHaveURL(/\/sign-in\?next=/)
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.requestCode(order.customer.phone)
    await signIn.enterCode("123456")
    await expect(page).toHaveURL(`${URLS.customer}/reports/${order.id}/ask`)
    await expect(page.getByLabel("Ask a question about your report")).toBeVisible()
  })

  test("signing out in one tab ends the session in the other", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const first = await openAs(customer)
    await first.goto(`${URLS.customer}/reports`)
    const second = await first.context().newPage()
    await second.goto(`${URLS.customer}/reports`)
    await first.getByRole("button", { name: "Account" }).or(first.locator("summary[aria-label='Account']")).click()
    await first.getByRole("button", { name: "Sign out" }).click()
    await expect(first).toHaveURL(`${URLS.customer}/`)
    await second.reload()
    await expect(second).toHaveURL(/\/sign-in/)
  })
})

test.describe("where sign-in sends the customer next", () => {
  const FALLBACK = /\/order\/property-type$/
  const UNSAFE = ["//evil.example", "/\\evil.example", "https://evil.example/", "javascript:alert(1)", "/sign-in", "/sign-in?next=%2Freports", "reports", ""]
  for (const next of UNSAFE) {
    test(`a signed-in customer at /sign-in?next=${JSON.stringify(next)} ends on our own site, at the default page`, async ({ factory, openAs }) => {
      const page = await openAs(await factory.createUser())
      await page.goto(`${URLS.customer}/sign-in?next=${encodeURIComponent(next)}`)
      await expect(page).toHaveURL(FALLBACK)
      expect(new URL(page.url()).origin).toBe(URLS.customer)
    })
  }

  for (const next of ["/reports", "/account", "/reports?x=1"]) {
    test(`a local ${next} is honoured`, async ({ factory, openAs }) => {
      const page = await openAs(await factory.createUser())
      await page.goto(`${URLS.customer}/sign-in?next=${encodeURIComponent(next)}`)
      await expect(page).toHaveURL(`${URLS.customer}${next}`)
    })
  }

  test("signing in from a deep link goes to the page that asked for it", async ({ anonymous, factory }) => {
    const customer = await factory.createUser()
    const page = await anonymous()
    await page.goto(`${URLS.customer}/account`)
    await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount/)
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.requestCode(customer.phone)
    await signIn.enterCode("123456")
    await expect(page).toHaveURL(`${URLS.customer}/account`)
  })

  test("the code step keeps the next page when the number is edited", async ({ anonymous, factory }) => {
    const customer = await factory.createUser()
    const page = await anonymous()
    await page.goto(`${URLS.customer}/sign-in?next=%2Freports`)
    await new SignInPage(page, URLS.customer).requestCode(customer.phone)
    await page.waitForURL(/verify/)
    await page.getByRole("link", { name: "Edit phone number" }).click()
    await expect(page).toHaveURL(/\/sign-in\?next=%2Freports/)
  })
})
