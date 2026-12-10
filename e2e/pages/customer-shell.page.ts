import type { Locator, Page } from "@playwright/test"

/** The header every signed-in page shares: notification bell, account menu and the small-screen menu. */
export class CustomerShellPage {
  readonly bell: Locator
  readonly bellWithUnread: Locator
  readonly markAllRead: Locator
  readonly caughtUp: Locator
  readonly mobileMenuButton: Locator
  readonly mobileNav: Locator

  constructor(readonly page: Page) {
    this.bell = page.getByRole("button", { name: /^(Notifications|\d+ unread notifications)$/ })
    this.bellWithUnread = page.getByRole("button", { name: /unread notifications$/ })
    this.markAllRead = page.getByRole("button", { name: "Mark all read" })
    this.caughtUp = page.getByText("You're all caught up.")
    this.mobileMenuButton = page.locator("summary[aria-label='Open menu']")
    this.mobileNav = page.getByRole("navigation", { name: "Mobile" })
  }

  entry(title: string) {
    return this.page.getByRole("button", { name: new RegExp(title) })
  }
  /** the dropdown's entries (the bell itself is a button too) */
  get entries() {
    return this.page.locator("ul.max-h-96 li button")
  }
  async openBell() {
    await this.bell.click()
  }
}
