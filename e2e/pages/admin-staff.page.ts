import type { Locator, Page } from "@playwright/test"
import { URLS } from "../support/env"

/** Admin app: the Staff page (grant / revoke generator and consultant roles). */
export class AdminStaffPage {
  readonly phone: Locator
  readonly role: Locator
  readonly name: Locator
  readonly fee: Locator
  readonly grant: Locator
  readonly status: Locator

  constructor(readonly page: Page) {
    this.phone = page.getByPlaceholder("Mobile number")
    this.role = page.locator('select[name="role"]')
    this.name = page.getByPlaceholder(/Consultant name/)
    this.fee = page.getByPlaceholder(/Fee in/)
    this.grant = page.getByRole("button", { name: "Grant role" })
    this.status = page.getByRole("status")
  }

  async open() {
    await this.page.goto(`${URLS.admin}/staff`)
    await this.page.waitForLoadState("networkidle") // typing before hydration is thrown away
  }

  async grantRole(phone: string, role: "report_generator" | "consultant" = "report_generator", consultant?: { name: string; fee: string }) {
    await this.phone.fill(phone)
    await this.role.selectOption(role)
    if (consultant) {
      await this.name.fill(consultant.name)
      await this.fee.fill(consultant.fee)
    }
    await this.grant.click()
  }

  row(text: string) {
    return this.page.locator("li", { hasText: text })
  }
}
