import { anonClient } from "../../support/supabase"
import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"

test.describe("order: Google Maps link added after payment", () => {
  test("a paid order without a location can have it added once", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer, status: "paid" })
    const page = await openAs(customer)

    await page.goto(`${URLS.customer}/reports`)
    await page.getByRole("link", { name: "Add Location" }).click()
    await page.getByLabel("Google Maps link").fill("https://maps.app.goo.gl/e2e")
    await page.getByRole("button", { name: "Save location" }).click()

    await expect(page).toHaveURL(/submitted/)
    await expect(page.getByRole("link", { name: "Add location" })).toHaveCount(0)
    const { data } = await db.from("orders").select("properties(latitude, longitude)").eq("id", order.id).single()
    expect(data).toMatchObject({ properties: { latitude: 30.647995, longitude: 76.738643 } })

    // saved once: the page is closed, and so is the API behind it
    await page.goto(`${URLS.customer}/reports/${order.id}/location`)
    await expect(page).toHaveURL(/submitted/)
    const api = anonClient()
    await api.auth.signInWithPassword({ email: customer.email, password: customer.password })
    const { error } = await api.rpc("save_property_location", { p_order: order.id, p_latitude: 1, p_longitude: 1 })
    expect(error?.message).toContain("order_locked")
  })
})
