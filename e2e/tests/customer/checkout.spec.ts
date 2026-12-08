import { anonClient } from "../../support/supabase"
import { expect, test } from "../../fixtures"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { URLS } from "../../support/env"

const FULL_COMPASS: Record<"entrance" | "center" | "last_wall", [number, string]> = { entrance: [100, "E"], center: [200, "S"], last_wall: [300, "NW"] }

test.describe("order: review & payment", () => {
  test("pays without compass directions, then each can be added once", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer, status: "draft", compass: { entrance: [100, "E"] } })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.gotoReview()
    await expect(page.getByText("1 direction recorded")).toBeVisible()
    await wizard.pay.click()
    await page.waitForURL(/submitted/)

    await page.goto(`${URLS.customer}/reports`)
    await page.getByRole("link", { name: "Add Compass" }).click()
    await expect(page.getByText("100° E")).toBeVisible()
    await expect(wizard.removeCompass("Entrance")).toHaveCount(0) // saved before payment: locked

    page.on("dialog", (d) => void d.accept())
    await wizard.typeCompass("Center", "45")
    await expect(page.getByText("45° NE")).toBeVisible()
    await wizard.typeCompass("Last Wall", "300")
    await expect(page.getByText("300° WNW")).toBeVisible()
    expect((await db.from("orders").select("compass_center_deg, compass_last_wall_deg").eq("id", order.id).single()).data).toEqual({ compass_center_deg: 45, compass_last_wall_deg: 300 })

    await page.goto(`${URLS.customer}/reports`)
    await expect(page.getByRole("link", { name: "Track Status" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Add Compass" })).toHaveCount(0)
  })

  test("a report costs Rs 1,499: shown on the button and charged", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer, status: "draft", compass: FULL_COMPASS })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.gotoReview()
    await expect(wizard.pay).toHaveText(/₹1,499/)
    await wizard.pay.click()
    await page.waitForURL(/submitted/)
    expect((await db.from("payments").select("amount_paise").eq("order_id", order.id).single()).data).toEqual({ amount_paise: 149900 })
  })

  test("review without any order cannot be paid", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    const wizard = new OrderWizardPage(page)
    await wizard.gotoReview()
    await expect(wizard.pay).toBeDisabled()
  })

  test("an invalid coupon is explained", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, status: "draft", compass: FULL_COMPASS })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.gotoReview()
    await wizard.applyCoupon("NOPE")
    await expect(page.getByText("That coupon code isn't valid for this purchase.")).toBeVisible()
  })

  test("a double-click on Pay charges once, and the paid order is locked", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer, status: "draft", compass: FULL_COMPASS })
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.gotoReview()
    await expect(page.getByText("3 directions recorded")).toBeVisible()
    await wizard.pay.dblclick()
    await page.waitForURL(/submitted/)

    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("paid")
    const { data: payments } = await db.from("payments").select("status").eq("order_id", order.id)
    expect(payments).toEqual([{ status: "paid" }])

    // the buyer gets a tax invoice for exactly what was charged
    await page.goto(`${URLS.customer}/reports/${order.id}/invoice`)
    await expect(page.getByRole("heading", { name: "Tax Invoice" })).toBeVisible()
    await expect(page.getByText(/GST @ 18%/)).toBeVisible()
    await expect(page.getByRole("button", { name: /Print/ })).toBeVisible()

    // locked: the same customer can no longer change compass readings through the API …
    const api = anonClient()
    await api.auth.signInWithPassword({ email: customer.email, password: customer.password })
    const { error } = await api.rpc("save_compass_heading", { p_order: order.id, p_slot: "center", p_deg: 10, p_cardinal: "N" })
    expect(error?.message).toMatch(/order_locked/)
    // … and a fresh request starts clean instead of resurrecting the paid order
    await page.goto(`${URLS.customer}/order/floor-plan`)
    await expect(page).toHaveURL(/property-details/)
    await expect(wizard.propertyName).toHaveValue("")
  })
})

test.describe("reports belong to their customer", () => {
  test("another customer can neither open nor download a delivered report", async ({ factory, openAs }) => {
    const owner = await factory.createUser()
    const order = await factory.createOrder({ customer: owner })
    await factory.deliverReport(order, await factory.createGenerator())

    const ownerPage = await openAs(owner)
    expect((await ownerPage.request.get(`${URLS.customer}/reports/${order.id}/download?dl=1`)).status()).toBe(200)

    const stranger = await openAs(await factory.createUser())
    expect((await stranger.goto(`${URLS.customer}/reports/${order.id}`))?.status()).toBe(404)
    expect((await stranger.goto(`${URLS.customer}/reports/${order.id}/invoice`))?.status()).toBe(404)
    expect((await stranger.request.get(`${URLS.customer}/reports/${order.id}/download?dl=1`)).status()).not.toBe(200)
  })
})
