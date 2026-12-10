import type { Locator, Page } from "@playwright/test"
import { URLS } from "../support/env"

/** /consultants/<slug>/schedule: calendar, slot list and the Continue button. */
export class SchedulePage {
  readonly continueButton: Locator
  readonly slots: Locator
  readonly nextMonth: Locator
  readonly error: Locator

  constructor(readonly page: Page) {
    this.continueButton = page.getByRole("button", { name: "Continue" })
    this.slots = page.getByRole("button", { name: /^\d\d:\d\d [AP]M$/ })
    this.nextMonth = page.getByRole("button", { name: "Next month" })
    this.error = page.getByRole("alert").filter({ hasText: /\w/ })
  }

  async open(slug: string) {
    await this.page.goto(`${URLS.customer}/consultants/${slug}/schedule`)
  }
  day(date: number) {
    return this.page.getByRole("button", { name: String(date), exact: true })
  }
  /** pick the Nth listed slot of a day (month change handled by the caller) */
  async pickSlot(index = 0) {
    await this.slots.nth(index).click()
  }
}
