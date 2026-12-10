import { randomUUID } from "node:crypto"
import { expect, test } from "../../fixtures/edge"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { ReviewPaymentPage } from "../../pages/review-payment.page"
import { URLS } from "../../support/env"

const ordersOf = async (db: Parameters<Parameters<typeof test>[2]>[0]["db"], userId: string) =>
  (await db.from("orders").select("id, status, properties(name, city, property_type)").eq("user_id", userId)).data ?? []

test.describe("order steps: deep links without a draft", () => {
  const TABLE: { path: string; lands: RegExp; why: string }[] = [
    { path: "/order/floor-plan", lands: /\/order\/property-details$/, why: "floor plan needs saved details" },
    { path: "/order/review", lands: /\/order\/property-details$/, why: "review needs a draft" },
    { path: "/order/submitted", lands: /\/reports$/, why: "no order in the link" },
    { path: "/order/submitted?order=not-a-uuid", lands: /\/reports$/, why: "a malformed order id" },
    { path: "/order/property-type", lands: /\/order\/property-type$/, why: "the first step is always open" },
    { path: "/order/property-details", lands: /\/order\/property-details$/, why: "details can be filled without a draft" },
  ]
  for (const { path, lands, why } of TABLE) {
    test(`${path} -> ${lands.source} (${why})`, async ({ factory, openAs }) => {
      const page = await openAs(await factory.createUser())
      await page.goto(`${URLS.customer}${path}`)
      await expect(page).toHaveURL(lands)
    })
  }

  test("a confirmation link for an order that does not exist is a 404", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    expect((await page.goto(`${URLS.customer}/order/submitted?order=${randomUUID()}`))?.status()).toBe(404)
  })

  test("a step that does not exist is a 404", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    expect((await page.goto(`${URLS.customer}/order/payment`))?.status()).toBe(404)
  })

  for (const status of ["paid", "delivered"] as const) {
    for (const step of ["floor-plan", "review"]) {
      test(`${step} after the order is ${status} starts a fresh request instead of reopening it`, async ({ factory, openAs, db }) => {
        const customer = await factory.createUser()
        const order = await factory.createOrder({ customer, status: "paid" })
        if (status === "delivered") await factory.deliverReport(order, await factory.createGenerator())
        const page = await openAs(customer)
        await page.goto(`${URLS.customer}/order/${step}`)
        await expect(page).toHaveURL(/property-details/)
        await expect(new OrderWizardPage(page).propertyName).toHaveValue("")
        expect((await ordersOf(db, customer.id)).map((o) => o.status)).toEqual([status])
      })
    }
  }

  test("someone else's order id on the confirmation page is a 404", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    const page = await openAs(await factory.createUser())
    expect((await page.goto(`${URLS.customer}/order/submitted?order=${order.id}`))?.status()).toBe(404)
  })
})

test.describe("order steps: refresh keeps the draft", () => {
  test("details: a saved draft comes back filled in after a refresh", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, status: "draft", propertyName: "Refresh Villa" })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await page.goto(`${URLS.customer}/order/property-details`)
    await expect(wizard.propertyName).toHaveValue("Refresh Villa")
    await page.reload()
    await expect(wizard.propertyName).toHaveValue("Refresh Villa")
  })

  test("details: refreshing before saving creates nothing", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.propertyName.fill("Never Saved")
    await page.reload()
    await expect(wizard.propertyName).toHaveValue("")
    expect(await ordersOf(db, customer.id)).toEqual([])
  })

  test("floor plan: uploaded plans and typed compass directions survive a refresh", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, status: "draft", plans: ["png", "pdf"], compass: { entrance: [100, "E"], last_wall: [300, "NW"] } })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await page.goto(`${URLS.customer}/order/floor-plan`)
    await expect(page.getByText("Upload Successful")).toHaveCount(2)
    await expect(wizard.readings).toHaveCount(2)
    await page.reload()
    await expect(page.getByText("Upload Successful")).toHaveCount(2)
    await expect(page.getByText("100° E")).toBeVisible()
    await expect(page.getByText("300° NW")).toBeVisible()
    await expect(wizard.toReview).toBeEnabled()
  })

  test("floor plan: a refresh right after uploading keeps the file", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.begin("Upload Then Refresh")
    await wizard.uploadFloorPlan({ name: "keep-me.png", mimeType: "image/png", buffer: Buffer.alloc(200, 3) })
    await expect(wizard.planUploaded).toBeVisible()
    await page.reload()
    await expect(page.getByText("keep-me.png")).toBeVisible()
    await expect(wizard.toReview).toBeEnabled()
  })

  test("review: Edit goes back to the details, filled in, and saving again keeps a single order", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, status: "draft", propertyName: "Before Edit" })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    const review = new ReviewPaymentPage(page)
    await review.open()
    await expect(page.getByText("Before Edit")).toBeVisible()
    await review.editDetails.click()
    await expect(page).toHaveURL(/property-details/)
    await expect(wizard.propertyName).toHaveValue("Before Edit")
    await wizard.propertyName.fill("After Edit")
    await wizard.city.selectOption("Delhi") // the factory's "Jaipur" is not one of the cities the form offers
    await wizard.continueButton.click()
    await page.waitForURL(/floor-plan/)
    const orders = await ordersOf(db, customer.id)
    expect(orders).toHaveLength(1)
    expect(orders[0]).toMatchObject({ status: "draft", properties: { name: "After Edit", city: "Delhi" } })
  })

  test("starting over from the first step reuses the draft instead of opening a second order", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.begin("Only One")
    await wizard.startResidential()
    await expect(wizard.propertyName).toHaveValue("Only One")
    await wizard.submitDetails("Only One Renamed")
    expect(await ordersOf(db, customer.id)).toMatchObject([{ status: "draft", properties: { name: "Only One Renamed" } }])
  })

  // BUG: apps/customer/components/order/property-type.tsx:46 keeps the chosen type only in page memory (order-context INITIAL is
  // residential), so refreshing /order/property-details silently turns an Industrial request into a Residential one and nothing on the
  // page shows the type. Suggested fix: link to /order/property-details?type=industrial and read it there (or show + persist the type).
  test.fixme("a refresh after choosing Industrial still creates an industrial order", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await page.goto(`${URLS.customer}/order/property-type`)
    await page.getByRole("link", { name: /Industrial/ }).first().click()
    await page.waitForURL(/property-details/)
    await page.reload()
    await wizard.submitDetails("Factory Unit")
    expect(await ordersOf(db, customer.id)).toMatchObject([{ properties: { property_type: "industrial" } }])
  })

  test("Industrial and Residential each create the matching property", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await page.goto(`${URLS.customer}/order/property-type`)
    await page.getByRole("link", { name: /Industrial/ }).first().click()
    await page.waitForURL(/property-details/)
    await wizard.submitDetails("Warehouse 9")
    await expect(page.getByRole("heading", { name: "Upload floor plan" })).toBeVisible()
    expect(await ordersOf(db, customer.id)).toMatchObject([{ properties: { name: "Warehouse 9", property_type: "industrial" } }])
    await new ReviewPaymentPage(page).open()
    await expect(page.getByText("Industrial", { exact: true })).toBeVisible()
  })
})

test.describe("order steps: property details input", () => {
  test("the chosen city is saved and shown on review", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.customerName.fill("City Tester")
    await wizard.propertyName.fill("Sea View")
    await wizard.city.selectOption("Mumbai")
    await wizard.continueButton.click()
    await page.waitForURL(/floor-plan/)
    expect(await ordersOf(db, customer.id)).toMatchObject([{ properties: { city: "Mumbai" } }])
    await new ReviewPaymentPage(page).open()
    await expect(page.getByText("Mumbai")).toBeVisible()
  })

  test("the customer's own name is stored on their profile", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.customerName.fill("  Asha Rao  ")
    await wizard.submitDetails("Named House")
    expect((await db.from("profiles").select("full_name").eq("id", customer.id).single()).data?.full_name).toBe("Asha Rao")
  })

  test("a name made of spaces only is refused and no order is created", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.customerName.fill("     ")
    await wizard.propertyName.fill("Valid Name")
    await wizard.continueButton.click()
    await expect(wizard.alerts.getByText("Enter your name")).toBeVisible()
    await expect(page).toHaveURL(/property-details/)
    expect(await ordersOf(db, customer.id)).toEqual([])
  })

  test("an empty property name cannot even be submitted", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.propertyName.fill("")
    await wizard.continueButton.click()
    await expect(page).toHaveURL(/property-details/)
    expect(await wizard.propertyName.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true)
    expect(await ordersOf(db, customer.id)).toEqual([])
  })

  const BAD_LINKS = [
    { link: "https://evil.example/maps", why: "not a Google host" },
    { link: "http://maps.app.goo.gl/e2e", why: "plain http" },
    { link: "javascript:alert(1)", why: "a script link" },
    { link: "https://google.com.evil.example/maps", why: "a look-alike host" },
    { link: "https://maps.app.goo.gl/" + "a".repeat(2100), why: "too long" },
  ]
  for (const { link, why } of BAD_LINKS) {
    test(`a maps link that is ${why} is refused and leaves no draft behind`, async ({ factory, openAs, db }) => {
      const customer = await factory.createUser()
      const page = await openAs(customer)
      const wizard = new OrderWizardPage(page)
      await wizard.startResidential()
      await wizard.customerName.fill("Link Tester")
      await wizard.propertyName.fill("Bad Link House")
      await wizard.mapsUrl.evaluate((el: HTMLInputElement) => el.removeAttribute("maxlength")) // the server must hold the line, not only the input
      await wizard.mapsUrl.fill(link)
      await wizard.continueButton.click()
      await expect(page).toHaveURL(/property-details/)
      await expect(wizard.alerts.getByText(/Paste a Google Maps share link|That link is too long/)).toBeVisible()
      expect(await ordersOf(db, customer.id)).toEqual([])
    })
  }

  test("text that is not a URL at all is stopped by the browser", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.customerName.fill("Link Tester")
    await wizard.propertyName.fill("Not A Url")
    await wizard.mapsUrl.fill("my house near the park")
    await wizard.continueButton.click()
    expect(await wizard.mapsUrl.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).toBe(true)
    await expect(page).toHaveURL(/property-details/)
    expect(await ordersOf(db, customer.id)).toEqual([])
  })

  test("a property name with markup is shown as plain text and runs nothing", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    let dialogs = 0
    page.on("dialog", (d) => { dialogs++; void d.dismiss() })
    const wizard = new OrderWizardPage(page)
    await wizard.begin(`<img src=x onerror=alert(1)> Villa`)
    await wizard.uploadFloorPlan({ name: "p.png", mimeType: "image/png", buffer: Buffer.alloc(50, 2) })
    await expect(wizard.planUploaded).toBeVisible()
    await new ReviewPaymentPage(page).open()
    await expect(page.getByText("<img src=x onerror=alert(1)> Villa")).toBeVisible()
    expect(dialogs).toBe(0)
  })

  test("a name with accents, emoji and a 120 character limit is stored as typed", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    const name = `Café घर 🏠 ${"x".repeat(100)}`.slice(0, 120)
    await wizard.begin(name)
    expect(await ordersOf(db, customer.id)).toMatchObject([{ properties: { name } }])
  })

  test("a double click on Continue creates one order", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.customerName.fill("Double Clicker")
    await wizard.propertyName.fill("Twice House")
    await wizard.city.selectOption({ index: 1 })
    await wizard.continueButton.dblclick()
    await page.waitForURL(/floor-plan/)
    expect(await ordersOf(db, customer.id)).toHaveLength(1)
  })
})
