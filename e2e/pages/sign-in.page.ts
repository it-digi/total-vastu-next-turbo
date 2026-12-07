import type { Locator, Page } from "@playwright/test"
import { DEV_OTP } from "../support/env"

/** Phone + one-time-code sign-in, identical in the customer and the staff apps. */
export class SignInPage {
  readonly phone: Locator
  readonly sendCode: Locator
  readonly verify: Locator
  readonly wrongCodeMessage: Locator
  readonly notRegisteredMessage: Locator

  constructor(readonly page: Page, private readonly baseUrl: string) {
    this.phone = this.page.getByPlaceholder("Enter phone number")
    this.sendCode = this.page.getByRole("button", { name: "Send verification code" })
    this.verify = this.page.getByRole("button", { name: /verify/i }).first()
    this.wrongCodeMessage = this.page.getByText("That code is incorrect or has expired")
    this.notRegisteredMessage = this.page.getByText("isn't registered for this portal")
  }

  async open() {
    await this.page.goto(`${this.baseUrl}/sign-in`)
  }

  async requestCode(phone: string) {
    await this.phone.fill(phone)
    await this.page.waitForLoadState("networkidle") // typing before hydration is thrown away
    await this.sendCode.click()
  }

  async enterCode(code: string) {
    await this.page.waitForURL(/verify/)
    await this.page.waitForLoadState("networkidle")
    for (const [i, digit] of [...code].entries()) await this.page.getByLabel(`Digit ${i + 1}`).fill(digit)
    await this.verify.click()
  }

  async signIn(phone: string, code = DEV_OTP) {
    await this.open()
    await this.requestCode(phone)
    await this.enterCode(code)
    await this.page.waitForURL((u) => !/sign-in/.test(u.pathname))
  }
}
