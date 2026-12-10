import type { Locator, Page } from "@playwright/test"

/** The "Add / Edit location" control in the plan editor's toolbar. */
export class LocationEditorPage {
  readonly input: Locator
  readonly save: Locator
  readonly cancel: Locator
  readonly open: Locator
  readonly stored: Locator
  readonly alert: Locator

  constructor(readonly page: Page) {
    this.input = page.getByLabel("Property location")
    this.save = page.getByRole("button", { name: "Save location" })
    this.cancel = page.getByRole("button", { name: "Cancel", exact: true })
    this.open = page.getByRole("button", { name: /^(Add|Edit) location$/ })
    this.stored = page.getByTitle("Stored property location")
    this.alert = page.getByRole("alert").filter({ hasText: /coordinates|link|editing|wrong/i })
  }

  /** Type into the field (opening it first when needed) and press Save. */
  async submit(value: string) {
    if (!(await this.input.isVisible())) await this.open.click()
    await this.input.fill(value)
    await this.save.click()
  }

  /** The text of the stored-location label as drawn: "Lat 28.613900, Long 77.209000". */
  static label(lat: number, lng: number) {
    return `Lat ${lat.toFixed(6)}, Long ${lng.toFixed(6)}`
  }
}
