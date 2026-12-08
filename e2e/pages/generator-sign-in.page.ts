import type { Locator, Page } from "@playwright/test"
import { URLS } from "../support/env"

/** Email + password sign-in of the report generator (the other apps use phone + code). */
export class GeneratorSignInPage {
  readonly email: Locator
  readonly password: Locator
  readonly submit: Locator
  readonly wrongCredentialsMessage: Locator

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email")
    this.password = page.getByLabel("Password", { exact: true })
    this.submit = page.getByRole("button", { name: "Sign in" })
    this.wrongCredentialsMessage = page.getByText("Wrong email or password")
  }

  async open(path = "/sign-in") {
    await this.page.goto(`${URLS.generator}${path}`)
    await this.page.waitForLoadState("networkidle") // typing before hydration is thrown away
  }

  async signIn(email: string, password: string) {
    await this.email.fill(email)
    await this.password.fill(password)
    await this.submit.click()
  }
}
