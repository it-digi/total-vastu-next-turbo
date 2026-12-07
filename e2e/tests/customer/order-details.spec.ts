import { expect, test } from "../../fixtures"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { URLS } from "../../support/env"

test.describe("order: property details", () => {
  test("a blank name is rejected with a readable message", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.propertyName.fill("     ")
    await wizard.continueButton.click()
    await expect(wizard.alerts.getByText("Enter a property name")).toBeVisible()
  })

  test("the name is capped at 120 characters", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.propertyName.fill("x".repeat(200))
    await expect(wizard.propertyName).toHaveValue("x".repeat(120))
  })

  test("a valid name creates a draft order and opens the floor-plan step", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    await new OrderWizardPage(page).begin("Edge House")
    const { data } = await db.from("orders").select("status, properties(name)").eq("user_id", customer.id).single()
    expect(data).toMatchObject({ status: "draft", properties: { name: "Edge House" } })
  })

  test("a Google Maps link stores the property's coordinates", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.mapsUrl.fill("https://maps.app.goo.gl/e2e")
    await wizard.submitDetails("Mapped House")
    const { data } = await db.from("orders").select("properties(latitude, longitude)").eq("user_id", customer.id).single()
    expect(data).toMatchObject({ properties: { latitude: 30.647995, longitude: 76.738643 } })
  })

  test("the floor-plan step without a saved draft goes back to details", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    await page.goto(`${URLS.customer}/order/floor-plan`)
    await expect(page).toHaveURL(/property-details/)
  })
})
