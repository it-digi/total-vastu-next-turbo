import type { Locator, Page } from "@playwright/test"
import { URLS } from "../support/env"

export type PayMethod = "upi" | "card" | "netbanking"
const METHOD_LABEL: Record<PayMethod, RegExp> = { upi: /UPI/, card: /Credit \/ Debit Card/, netbanking: /Net Banking/ }

/** /order/review: the summary of the order, the coupon box and the Pay button. */
export class ReviewPaymentPage {
  readonly pay: Locator
  readonly couponToggle: Locator
  readonly couponInput: Locator
  readonly couponApply: Locator
  readonly editDetails: Locator
  readonly floorPlanAlert: Locator
  readonly payAlert: Locator

  constructor(readonly page: Page) {
    this.pay = page.getByRole("button", { name: /^(Pay|Processing)/ })
    this.couponToggle = page.getByRole("button", { name: /^(Apply|Change) Coupon$/ })
    this.couponInput = page.getByLabel("Coupon code")
    this.couponApply = page.getByRole("button", { name: "Apply", exact: true })
    this.editDetails = page.getByRole("link", { name: "Edit" })
    this.floorPlanAlert = page.getByRole("alert").filter({ hasText: "Please upload your floor plan" })
    // inside <main>: Next's route announcer (outside it) is an alert too, and reads out the page title after every navigation
    this.payAlert = page.locator("main").getByRole("alert").filter({ hasText: /\w/ })
  }

  async open() {
    await this.page.goto(`${URLS.customer}/order/review`)
  }

  method(m: PayMethod) {
    return this.page.getByRole("radio", { name: METHOD_LABEL[m] })
  }
  async choose(m: PayMethod) {
    await this.page.locator("label").filter({ hasText: METHOD_LABEL[m] }).click()
  }

  async applyCoupon(code: string) {
    if (!(await this.couponInput.isVisible())) await this.couponToggle.click()
    await this.couponInput.fill(code)
    await this.couponApply.click()
  }

  /**
   * Records every moment an alert containing `text` is on screen (also across page loads), so a test can prove a message
   * that flashes for one frame never appeared. Call before the first navigation.
   */
  async recordAlerts(text: string) {
    await this.page.addInitScript((needle) => {
      const key = "__alerts_seen"
      const scan = () => {
        for (const el of document.querySelectorAll("[role=alert]")) {
          if ((el.textContent ?? "").includes(needle)) {
            const seen = JSON.parse(sessionStorage.getItem(key) ?? "[]") as string[]
            seen.push(`${location.pathname}: ${(el.textContent ?? "").trim()}`)
            sessionStorage.setItem(key, JSON.stringify(seen))
          }
        }
      }
      new MutationObserver(scan).observe(document, { childList: true, subtree: true, characterData: true })
    }, text)
  }
  seenAlerts(): Promise<string[]> {
    return this.page.evaluate(() => JSON.parse(sessionStorage.getItem("__alerts_seen") ?? "[]") as string[])
  }

  /** Holds the payment request (not the price quote) for `ms`, to widen the window in which a transient state would show. */
  async slowPayment(ms: number) {
    await this.page.route("**/*", async (route) => {
      const req = route.request()
      if (req.method() === "POST" && req.headers()["next-action"] && /"method"\s*:/.test(req.postData() ?? "")) await new Promise((r) => setTimeout(r, ms))
      await route.continue()
    })
  }
}
