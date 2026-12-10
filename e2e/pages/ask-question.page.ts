import type { Locator, Page } from "@playwright/test"
import { URLS } from "../support/env"

/** /reports/<order>/ask: write a question for the team about a delivered report. */
export class AskQuestionPage {
  readonly text: Locator
  readonly send: Locator
  readonly attach: Locator
  readonly alert: Locator
  readonly freeLeft: Locator

  constructor(readonly page: Page) {
    this.text = page.getByLabel("Ask a question about your report")
    this.send = page.getByRole("button", { name: /Send/ })
    this.attach = page.locator("input[type=file]")
    this.alert = page.getByRole("alert").filter({ hasText: /\w/ })
    this.freeLeft = page.getByText(/free questions? available/)
  }

  async open(orderId: string) {
    await this.page.goto(`${URLS.customer}/reports/${orderId}/ask`)
  }
  suggestion(text: RegExp | string) {
    return this.page.getByRole("button", { name: text })
  }
}
