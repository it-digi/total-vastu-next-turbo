import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"

test.describe("consultant app: signed out", () => {
  const PATHS = ["/", "/reports", "/consultations", "/schedule", "/profile", "/earnings", "/messages", "/notifications"]
  for (const path of PATHS) {
    test(`${path} redirects to sign-in and remembers the page`, async ({ anonymous }) => {
      const page = await anonymous()
      await page.goto(`${URLS.consultant}${path}`)
      await expect(page).toHaveURL(/\/sign-in/)
      expect(new URL(page.url()).searchParams.get("next")).toBe(path)
    })
  }

  test("a deep link to a report keeps its id in next", async ({ anonymous }) => {
    const page = await anonymous()
    const target = "/reports/00000000-0000-4000-8000-000000000000"
    await page.goto(`${URLS.consultant}${target}`)
    expect(new URL(page.url()).searchParams.get("next")).toBe(target)
  })
})

test.describe("consultant app: signed in", () => {
  test("a linked consultant whose listing was deactivated is told there is no consultant account", async ({ factory, openAs, db }) => {
    const consultant = await factory.createConsultant()
    const page = await openAs(consultant)
    try {
      await db.from("consultants").update({ is_active: false }).eq("id", consultant.consultantId)
      await page.goto(URLS.consultant)
      await expect(page).toHaveURL(/no-access/)
      await expect(page.getByRole("heading", { name: "No consultant account" })).toBeVisible()
    } finally {
      await db.from("consultants").update({ is_active: true }).eq("id", consultant.consultantId)
    }
  })

  test("a consultant who is reactivated gets in again without signing in again", async ({ factory, openAs, db }) => {
    const consultant = await factory.createConsultant()
    const page = await openAs(consultant)
    try {
      await db.from("consultants").update({ is_active: false }).eq("id", consultant.consultantId)
      await page.goto(URLS.consultant)
      await expect(page).toHaveURL(/no-access/)
    } finally {
      await db.from("consultants").update({ is_active: true }).eq("id", consultant.consultantId)
    }
    await page.goto(`${URLS.consultant}/no-access`)
    await expect(page).not.toHaveURL(/no-access/)
  })

  const BAD_REPORTS = [
    ["a malformed id", () => "not-a-uuid"],
    ["an unknown id", () => "00000000-0000-4000-8000-000000000000"],
  ] as const
  for (const [label, id] of BAD_REPORTS) {
    test(`the report page of ${label} is a 404`, async ({ factory, openAs }) => {
      const page = await openAs(await factory.createConsultant())
      expect((await page.goto(`${URLS.consultant}/reports/${id()}`))?.status()).toBe(404)
    })
  }

  test("a delivered report of a customer who never booked this consultant is a 404", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder()
    await factory.deliverReport(order, generator)
    const page = await openAs(await factory.createConsultant())
    expect((await page.goto(`${URLS.consultant}/reports/${order.id}`))?.status()).toBe(404)
    await expect(page.locator("body")).not.toContainText(order.customer.name)
  })

  test("the consultation page of a booking that belongs to another consultant's customer is a 404", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const other = await factory.anyConsultant()
    const booking = await factory.createBooking({ customer, consultantId: other.id, status: "confirmed" })
    const page = await openAs(await factory.createConsultant("rohit-verma"))
    expect((await page.goto(`${URLS.consultant}/consultations/${booking.id}`))?.status()).toBe(404)
  })

  test("the schedule, earnings and profile pages load for a consultant", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createConsultant())
    for (const path of ["/schedule", "/earnings", "/profile", "/reports", "/consultations"]) {
      const res = await page.goto(`${URLS.consultant}${path}`)
      expect(res?.status(), path).toBe(200)
      await expect(page, path).not.toHaveURL(/no-access|sign-in/)
    }
  })
})
