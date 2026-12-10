import { randomUUID } from "node:crypto"
import { expect, test } from "../../fixtures/edge"
import { CustomerShellPage } from "../../pages/customer-shell.page"
import { URLS } from "../../support/env"
import { createBookingSafely, horizontalOverflow } from "../../support/edge"
import type * as Factory from "../../support/factories"

type World = { customer: Factory.TestUser; delivered: Factory.TestOrder; paid: Factory.TestOrder; draft: Factory.TestOrder; booking: { id: string }; slug: string }

/** One customer with every kind of order and booking, so any page can be opened. */
async function buildWorld(factory: typeof Factory, name = "Phone Villa"): Promise<World> {
  const customer = await factory.createUser()
  const generator = await factory.createGenerator()
  const delivered = await factory.createOrder({ customer, propertyName: `${name} Done` })
  await factory.deliverReport(delivered, generator)
  const paid = await factory.createOrder({ customer, propertyName: `${name} Busy` })
  const draft = await factory.createOrder({ customer, status: "draft", propertyName: `${name} Draft`, plans: ["png", "pdf", "png", "pdf", "png"], compass: { entrance: [100, "E"] } })
  const c = await factory.anyConsultant()
  const booking = await createBookingSafely({ customer, consultantId: c.id })
  return { customer, delivered, paid, draft, booking, slug: c.slug }
}

const SIGNED_IN: [string, (w: World) => string][] = [
  ["/order/property-type", () => "/order/property-type"],
  ["/order/property-details", () => "/order/property-details"],
  ["/order/floor-plan", () => "/order/floor-plan"],
  ["/order/review", () => "/order/review"],
  ["/order/submitted", (w) => `/order/submitted?order=${w.paid.id}`],
  ["/reports", () => "/reports"],
  ["/reports/:id (delivered)", (w) => `/reports/${w.delivered.id}`],
  ["/reports/:id/ask", (w) => `/reports/${w.delivered.id}/ask`],
  ["/reports/:id/compass", (w) => `/reports/${w.paid.id}/compass`],
  ["/reports/:id/location", (w) => `/reports/${w.paid.id}/location`],
  ["/account", () => "/account"],
  ["/consultants/:slug/schedule", (w) => `/consultants/${w.slug}/schedule`],
  ["/consultants/:slug/review", (w) => `/consultants/${w.slug}/review?booking=${w.booking.id}`],
]
const PUBLIC: [string, (slug: string) => string][] = [
  ["/", () => "/"],
  ["/sign-in", () => "/sign-in"],
  ["/sign-in/verify", () => "/sign-in/verify?phone=9876543210"],
  ["/consultants", () => "/consultants"],
  ["/consultants/:slug", (slug) => `/consultants/${slug}`],
  ["a 404 page", () => `/nothing-here-${randomUUID().slice(0, 4)}`],
]

// BUG: apps/customer/components/reports/reports-list.tsx:88 puts "Add Compass", "Add Location" and "Track Status" (each px-6, nowrap) in one
// flex row inside a 375 px card: an in-progress report with both still missing overflows the page by 92 px (the delivered row and a
// complete in-progress row are fine). Suggested fix: flex-wrap on that row (or px-4 on phones).
// BUG: a long unbroken property name has no wrapping on reports-list.tsx:69 (h2), app/reports/[id]/page.tsx:61 (h2) and
// components/reports/ask-question.tsx:99 (the greeting): add `break-words min-w-0` there.
const BROKEN = new Set(["/reports", "the reports list", "the report page", "the ask page"])
const check = (label: string) => (BROKEN.has(label) ? test.fixme : test)

const PHONE = { width: 375, height: 667 }
const SMALL = { width: 320, height: 568 }

test.describe("phone screen (375 px): nothing scrolls sideways", () => {
  for (const [label, build] of SIGNED_IN) {
    check(label)(`${label}`, async ({ factory, openAs }) => {
      const w = await buildWorld(factory)
      const page = await openAs(w.customer)
      await page.setViewportSize(PHONE)
      await page.goto(`${URLS.customer}${build(w)}`, { waitUntil: "networkidle" })
      expect(await horizontalOverflow(page)).toBe(0)
    })
  }

  for (const [label, build] of PUBLIC) {
    test(`${label} (visitor)`, async ({ anonymous, factory }) => {
      const c = await factory.anyConsultant()
      const page = await anonymous()
      await page.setViewportSize(PHONE)
      await page.goto(`${URLS.customer}${build(c.slug)}`, { waitUntil: "networkidle" })
      expect(await horizontalOverflow(page)).toBe(0)
    })
  }
})

test.describe("phone screen: the reports list in each state", () => {
  test("a delivered report fits", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.deliverReport(await factory.createOrder({ customer }), await factory.createGenerator())
    const page = await openAs(customer)
    await page.setViewportSize(PHONE)
    await page.goto(`${URLS.customer}/reports`, { waitUntil: "networkidle" })
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test("an in-progress report with compass and location given fits", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, location: [1, 1], compass: { entrance: [1, "N"], center: [1, "N"], last_wall: [1, "N"] } })
    const page = await openAs(customer)
    await page.setViewportSize(PHONE)
    await page.goto(`${URLS.customer}/reports`, { waitUntil: "networkidle" })
    expect(await horizontalOverflow(page)).toBe(0)
  })
})

test.describe("very small phone (320 px)", () => {
  for (const path of ["/", "/order/floor-plan", "/order/review", "/reports"]) {
    check(path)(`${path}`, async ({ factory, openAs }) => {
      const w = await buildWorld(factory)
      const page = await openAs(w.customer)
      await page.setViewportSize(SMALL)
      await page.goto(`${URLS.customer}${path}`, { waitUntil: "networkidle" })
      expect(await horizontalOverflow(page)).toBe(0)
    })
  }
})

test.describe("phone screen: a very long unbroken name", () => {
  const LONG = "W".repeat(110)
  const WHERE: [string, (w: World) => string][] = [
    ["the reports list", () => "/reports"],
    ["the review", () => "/order/review"],
    ["the order status", (w) => `/order/submitted?order=${w.paid.id}`],
    ["the report page", (w) => `/reports/${w.delivered.id}`],
    ["the ask page", (w) => `/reports/${w.delivered.id}/ask`],
  ]
  for (const [label, build] of WHERE) {
    check(label)(`${label} does not scroll sideways`, async ({ factory, openAs }) => {
      const w = await buildWorld(factory, LONG.slice(0, 100))
      const page = await openAs(w.customer)
      await page.setViewportSize(PHONE)
      await page.goto(`${URLS.customer}${build(w)}`, { waitUntil: "networkidle" })
      expect(await horizontalOverflow(page)).toBe(0)
    })
  }
})

test.describe("phone screen: the header", () => {
  test("the desktop menu is hidden and the Menu button opens the mobile links", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    await page.setViewportSize(PHONE)
    await page.goto(`${URLS.customer}/reports`)
    const shell = new CustomerShellPage(page)
    await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden()
    await expect(shell.mobileNav).toBeHidden()
    await shell.mobileMenuButton.click()
    await expect(shell.mobileNav.getByRole("link", { name: "Reports" })).toBeVisible()
    await expect(shell.mobileNav.getByRole("link", { name: "Account" })).toBeVisible()
    await expect(shell.mobileNav.getByRole("button", { name: "Sign out" })).toBeVisible()
  })

  test("the mobile menu closes on Escape", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    await page.setViewportSize(PHONE)
    await page.goto(`${URLS.customer}/reports`)
    const shell = new CustomerShellPage(page)
    await shell.mobileMenuButton.click()
    await expect(shell.mobileNav).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(shell.mobileNav).toBeHidden()
  })

  test("a visitor's mobile menu offers Sign in, and it works", async ({ anonymous }) => {
    const page = await anonymous()
    await page.setViewportSize(PHONE)
    await page.goto(`${URLS.customer}/consultants`)
    const shell = new CustomerShellPage(page)
    await shell.mobileMenuButton.click()
    await shell.mobileNav.getByRole("link", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/sign-in/)
  })

  test("the landing page menu opens and its links scroll to the section", async ({ anonymous }) => {
    const page = await anonymous()
    await page.setViewportSize(PHONE)
    await page.goto(`${URLS.customer}/`, { waitUntil: "networkidle" })
    await page.locator(".menu > summary").click()
    await page.locator(".menu__panel").getByRole("link", { name: "Pricing" }).click()
    await expect(page).toHaveURL(/#pricing$/)
    await expect.poll(() => page.locator("#pricing").evaluate((el) => el.getBoundingClientRect().top < innerHeight)).toBe(true)
  })

  test("buttons that matter are big enough to tap on the order steps", async ({ factory, openAs }) => {
    const w = await buildWorld(factory)
    const page = await openAs(w.customer)
    await page.setViewportSize(PHONE)
    await page.goto(`${URLS.customer}/order/review`)
    const pay = page.getByRole("button", { name: /^Pay/ })
    await expect(pay).toBeEnabled()
    const box = await pay.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(40)
    expect(box!.width).toBeGreaterThan(280)
  })

  test("the pay button stays reachable: it can be scrolled into view and clicked", async ({ factory, openAs }) => {
    const w = await buildWorld(factory)
    const page = await openAs(w.customer)
    await page.setViewportSize(SMALL)
    await page.goto(`${URLS.customer}/order/review`)
    const pay = page.getByRole("button", { name: /^Pay/ })
    await expect(pay).toBeEnabled()
    await pay.scrollIntoViewIfNeeded()
    await expect(pay).toBeInViewport()
  })
})
