import type { Locator, Page } from "@playwright/test"
import { expect } from "@playwright/test"
import { URLS } from "../support/env"

export type Step = "1. Geometry & Rooms" | "2. Maps & Orientation" | "3. Zones & Balance" | "4. Review & Remedies" | "5. Report"

/** The report generator's task workspace (/tasks/:id). */
export class WorkspacePage {
  /** editor: the orientation control (0 = North at the bottom of the plan, growing clockwise) */

  readonly header: Locator
  readonly loading: Locator
  readonly saved: Locator
  readonly customerPanel: Locator
  readonly orientationRequired: Locator
  readonly applyCustomerCompass: Locator
  readonly northRotation: Locator
  readonly clockwise: Locator
  readonly anticlockwise: Locator
  readonly northAtBottom: Locator
  readonly startReportButton: Locator
  readonly deliverButton: Locator
  readonly deliverDialog: Locator
  readonly locationError: Locator

  constructor(readonly page: Page) {
    this.header = this.page.locator("header").first()
    this.loading = this.page.getByText("Loading the floor plan…")
    this.saved = this.page.getByText("All changes saved")
    this.customerPanel = this.page.getByRole("complementary", { name: "Customer submission" })
    this.orientationRequired = this.page.getByRole("heading", { name: "Orientation required" })
    this.applyCustomerCompass = this.page.getByRole("button", { name: /Apply Customer Compass/ })
    this.northRotation = this.page.locator('input[type="number"]').first()
    this.clockwise = this.page.getByRole("button", { name: "+1°" })
    this.anticlockwise = this.page.getByRole("button", { name: "-1°" })
    this.northAtBottom = this.page.getByRole("button", { name: /0° North \(Bottom\)/ })
    this.startReportButton = this.page.getByRole("button", { name: "Data verified — start report" })
    this.deliverButton = this.page.getByRole("button", { name: "Generate report" })
    this.deliverDialog = this.page.getByRole("dialog", { name: "Deliver report" })
    this.locationError = this.page.getByText("Enter coordinates or a Google Maps link")
  }

  async editLocation(value: string) {
    const input = this.page.getByLabel("Property location")
    if (!(await input.isVisible())) await this.page.getByRole("button", { name: /^(Add|Edit) location$/ }).click()
    await input.fill(value)
    await this.page.getByRole("button", { name: "Save location" }).click()
  }

  async open(orderId: string) {
    await this.page.goto(`${URLS.generator}/tasks/${orderId}`)
    await this.planLoaded()
  }

  async planLoaded() {
    await this.loading.waitFor({ state: "hidden" })
  }

  step(name: Step) {
    return this.page.getByRole("button", { name })
  }
  async goTo(name: Step) {
    await this.step(name).click()
  }

  /** A page of the on-screen report preview, picked from its tab bar. */
  async openReportPage(title: string) {
    await this.page.getByRole("button", { name: new RegExp(`^\\d+\\. ${title}$`) }).click()
  }

  async openCustomerPanel() {
    await this.page.getByRole("button", { name: "Customer" }).click()
    return this.customerPanel
  }

  /** Plot accepted (Next): the minimum the editor needs before orientation (room marking is switched off). */
  async confirmPlot() {
    await this.goTo("1. Geometry & Rooms")
    await this.planLoaded()
    await this.page.getByTitle(/Satellite & Orientation/).click()
  }

  /** A complete floor: a plot, North at the bottom. */
  async completeFloor() {
    await this.confirmPlot()
    await this.goTo("3. Zones & Balance")
    await this.page.getByRole("button", { name: /Use 0° North/ }).click()
    await this.page.getByText("Total area").waitFor()
  }

  async expectSaved() {
    await expect(this.saved).toBeVisible({ timeout: 20_000 })
  }
}
