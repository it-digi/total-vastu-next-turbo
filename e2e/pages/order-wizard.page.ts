import type { Locator, Page } from "@playwright/test"
import type { TestFile } from "./types"
import { URLS } from "../support/env"

export type CompassSlot = "Entrance" | "Center" | "Last Wall"

/** The customer's order screens: property details -> floor plan + compass -> review & payment. */
export class OrderWizardPage {
  readonly customerName: Locator
  readonly propertyName: Locator
  readonly city: Locator
  readonly mapsUrl: Locator
  readonly continueButton: Locator
  readonly floorPlanButton: Locator
  readonly planUploaded: Locator
  readonly toReview: Locator
  readonly pay: Locator
  readonly readings: Locator
  readonly alerts: Locator

  constructor(readonly page: Page) {
    this.customerName = this.page.locator("#customer-name")
    this.propertyName = this.page.locator("#property-name")
    this.city = this.page.locator("#city")
    this.mapsUrl = this.page.locator("#maps-url")
    this.continueButton = this.page.getByRole("button", { name: "Continue" })
    this.floorPlanButton = this.page.getByRole("button", { name: /Upload Floor Plan|Upload Another Plan/ })
    this.planUploaded = this.page.getByText("Upload Successful")
    this.toReview = this.page.getByRole("button", { name: "Continue to Review & Payment" })
    this.pay = this.page.getByRole("button", { name: /^Pay/ })
    this.readings = this.page.getByText("Direction Saved")
    this.alerts = this.page.getByRole("alert").filter({ hasText: /\w/ }) // Next's route announcer is an empty alert too
  }

  async startResidential() {
    await this.page.goto(`${URLS.customer}/order/property-type`)
    await this.page.getByRole("link", { name: /Residential/ }).first().click()
    await this.page.waitForURL(/property-details/)
  }

  /** property type -> details -> lands on the floor-plan step with a draft order saved */
  async begin(name: string) {
    await this.startResidential()
    await this.submitDetails(name)
  }

  async submitDetails(name: string) {
    if (!(await this.customerName.inputValue())) await this.customerName.fill("E2E Customer")
    await this.propertyName.fill(name)
    await this.city.selectOption({ index: 1 })
    await this.continueButton.click()
    await this.page.waitForURL(/floor-plan/)
  }

  async upload(button: Locator, file: TestFile | string) {
    const [chooser] = await Promise.all([this.page.waitForEvent("filechooser"), button.click()])
    await chooser.setFiles(file)
  }

  uploadFloorPlan(file: TestFile | string) {
    return this.upload(this.floorPlanButton, file)
  }

  removePlan(fileName: string) {
    return this.page.getByRole("button", { name: `Remove ${fileName}` }).click()
  }

  compassUpload(slot: CompassSlot) {
    return this.page.getByRole("button", { name: `Upload ${slot} compass direction` })
  }
  uploadCompass(slot: CompassSlot, file: TestFile) {
    return this.upload(this.compassUpload(slot), file)
  }
  removeCompass(slot: CompassSlot) {
    return this.page.getByRole("button", { name: `Remove ${slot} direction` })
  }

  /** "Enter Manually" toggle, then type degrees into a slot. `saveCompass` stores all typed slots. */
  async typeCompass(slot: CompassSlot, degrees: string) {
    await this.page.getByRole("button", { name: "Enter Manually" }).click()
    await this.degreesInput(slot).pressSequentially(degrees)
  }
  saveCompass() {
    return this.page.getByRole("button", { name: "Save directions" }).click()
  }
  degreesInput(slot: CompassSlot) {
    return this.page.getByLabel(`${slot} direction (`)
  }

  async gotoReview() {
    await this.page.goto(`${URLS.customer}/order/review`)
  }
  async applyCoupon(code: string) {
    await this.page.getByRole("button", { name: "Apply Coupon" }).click()
    await this.page.getByLabel("Coupon code").fill(code)
    await this.page.getByRole("button", { name: "Apply", exact: true }).click()
  }
}
