import type { Locator, Page } from "@playwright/test"
import { URLS } from "../support/env"

export type Enquiry = { name: string; phone: string; email: string; topic: string; message: string }

/** The "Send message" form on the customer landing page. */
export class ContactFormPage {
  readonly name: Locator
  readonly phone: Locator
  readonly email: Locator
  readonly topic: Locator
  readonly message: Locator
  readonly send: Locator
  readonly thanks: Locator
  readonly status: Locator
  /** hidden field only a bot fills in */
  readonly trap: Locator

  constructor(readonly page: Page) {
    this.name = page.getByLabel("Full name")
    this.phone = page.getByLabel("Mobile number")
    this.email = page.getByLabel("Email address")
    this.topic = page.getByLabel("I need help with")
    this.message = page.getByLabel("Your message")
    this.send = page.getByRole("button", { name: "Send message" })
    this.thanks = page.getByRole("heading", { name: "Thank you, we got your message" })
    this.status = page.locator(".contact-form [role='status']")
    this.trap = page.locator("input[name='website']")
  }

  /** `visitor` is the address the server rate-limits by, so every test can be its own visitor. */
  async open(visitor: string) {
    await this.page.setExtraHTTPHeaders({ "x-forwarded-for": visitor })
    await this.page.goto(`${URLS.customer}/#contact`, { waitUntil: "networkidle" })
  }

  async fill(e: Enquiry) {
    await this.name.fill(e.name)
    await this.phone.fill(e.phone)
    await this.email.fill(e.email)
    await this.topic.selectOption(e.topic)
    await this.message.fill(e.message)
  }
}
