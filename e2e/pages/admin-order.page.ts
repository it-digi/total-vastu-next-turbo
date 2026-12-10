import type { Locator, Page } from "@playwright/test"
import { URLS } from "../support/env"

/** Admin app: one order (assignment, status, uploads, timeline). */
export class AdminOrderPage {
  readonly generator: Locator
  readonly assign: Locator
  readonly reassign: Locator
  readonly nextStatus: Locator
  readonly note: Locator
  readonly updateStatus: Locator
  readonly status: Locator

  constructor(readonly page: Page) {
    this.generator = page.locator("#u-generator")
    this.assign = page.getByRole("button", { name: "Assign", exact: true })
    this.reassign = page.getByRole("button", { name: "Reassign", exact: true })
    this.nextStatus = page.locator('select[name="status"]')
    this.note = page.getByPlaceholder("Note (optional)")
    this.updateStatus = page.getByRole("button", { name: "Update status" })
    this.status = page.getByRole("status")
  }

  async open(orderId: string) {
    const res = await this.page.goto(`${URLS.admin}/orders/${orderId}`)
    await this.page.waitForLoadState("networkidle")
    return res
  }
}
