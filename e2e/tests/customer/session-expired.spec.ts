import { expect, test } from "../../fixtures"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { TINY_PNG } from "../../support/files"

test.describe("a session that ends while a page is open", () => {
  test("saving the property details goes to sign-in, and remembers the page", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.mapsUrl.fill("https://maps.app.goo.gl/e2e")
    await page.context().clearCookies()
    await wizard.propertyName.fill("Expired House")
    await wizard.continueButton.click()
    await expect(page).toHaveURL(/\/sign-in\?next=%2Forder%2Fproperty-details/)
  })

  test("uploading a floor plan goes to sign-in too", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    const wizard = new OrderWizardPage(page)
    await wizard.begin("Expired Upload")
    await page.context().clearCookies()
    await wizard.uploadFloorPlan({ name: "plan.png", mimeType: "image/png", buffer: TINY_PNG })
    await expect(page).toHaveURL(/\/sign-in\?next=%2Forder%2Ffloor-plan/)
  })
})
