import type { Page } from "@playwright/test"
import { URLS } from "../support/env"

export class GeneratorQueuePage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto(URLS.generator)
  }

  taskCard(propertyName: string) {
    return this.page.locator("li", { hasText: propertyName })
  }

  /** Claim an unassigned order; lands in its workspace. */
  async claim(propertyName: string) {
    await this.taskCard(propertyName).getByRole("button", { name: /Claim/ }).click()
    await this.page.waitForURL(/\/tasks\//)
  }
}
