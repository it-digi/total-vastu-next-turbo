import type { Locator, Page } from "@playwright/test"
import { GeneratorSignInPage } from "./generator-sign-in.page"

/** Sign-in controls the basic page object does not need: password visibility, the alert, form-only filling. */
export class GeneratorAuthPage extends GeneratorSignInPage {
  readonly alert: Locator
  readonly showPassword: Locator
  readonly hidePassword: Locator

  constructor(page: Page) {
    super(page)
    this.alert = page.locator("form").getByRole("alert") // not Next's route announcer
    this.showPassword = page.getByRole("button", { name: "Show password" })
    this.hidePassword = page.getByRole("button", { name: "Hide password" })
  }

  async fill(email: string, password: string) {
    await this.email.fill(email)
    await this.password.fill(password)
  }
}
