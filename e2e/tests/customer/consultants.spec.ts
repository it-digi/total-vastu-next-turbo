import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"

test.describe("consultant directory and profile", () => {
  test("lists consultants, filters by category and opens a profile", async ({ anonymous }) => {
    const page = await anonymous()
    await page.goto(`${URLS.customer}/consultants`)
    const cards = page.getByRole("heading", { level: 2 })
    await expect(cards.first()).toBeVisible()
    for (const tab of ["Residential", "Industrial", "Commercial", "All"]) {
      await page.getByRole("tab", { name: tab }).click()
      await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true")
    }
    await page.getByRole("link", { name: "View Profile" }).first().click()
    await expect(page.getByRole("link", { name: /Book a Session/ })).toBeVisible()
    await expect(page.getByText("Areas of Expertise")).toBeVisible()
  })
})

test.describe("booking a consultation", () => {
  test("pick a day and a slot, review, pay and get the confirmation with a calendar file", async ({ factory, openAs, db }) => {
    const consultant = await factory.anyConsultant()
    const customer = await factory.createUser()
    const page = await openAs(customer)

    let day: { date: number; month: number } | undefined
    for (let d = 2; d < 14 && !day; d++) {
      const iso = new Date(Date.now() + d * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
      const { data } = await db.rpc("available_slots", { p_consultant: consultant.id, p_date: iso })
      if (data?.length) day = { date: Number(iso.slice(8)), month: Number(iso.slice(5, 7)) }
    }
    expect(day, "the consultant has an open day").toBeDefined()

    await page.goto(`${URLS.customer}/consultants/${consultant.slug}/schedule`)
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled()
    if (day!.month !== new Date().getMonth() + 1) await page.getByRole("button", { name: "Next month" }).click()
    await page.getByRole("button", { name: String(day!.date), exact: true }).click()
    await page.getByRole("button", { name: /^\d\d:\d\d [AP]M$/ }).first().click()
    await page.getByRole("button", { name: "Continue" }).click()

    await page.waitForURL(/\/review/)
    await expect(page.getByText(/Slot held for you for \d\d:\d\d/)).toBeVisible()
    await page.getByRole("button", { name: /^Pay/ }).click()
    await page.waitForURL(/confirmed/)
    await expect(page.getByRole("heading", { name: "Booking Confirmed!" })).toBeVisible()
    expect(await page.getByRole("link", { name: /Add to Calendar/ }).getAttribute("href")).toMatch(/^data:text\/calendar/)
    expect((await db.from("bookings").select("status").eq("user_id", customer.id).single()).data?.status).toBe("confirmed")
    await page.getByRole("link", { name: /View Booking/ }).click()
    await expect(page).toHaveURL(/\/reports/)
  })

  test("a slot someone else takes first is refused with an explanation", async ({ factory, openAs, db }) => {
    const consultant = await factory.anyConsultant()
    let day: { iso: string; date: number; month: number } | undefined
    for (let d = 2; d < 14 && !day; d++) {
      const iso = new Date(Date.now() + d * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
      const { data } = await db.rpc("available_slots", { p_consultant: consultant.id, p_date: iso })
      if (data?.length) day = { iso, date: Number(iso.slice(8)), month: Number(iso.slice(5, 7)) }
    }
    const open = async () => {
      const page = await openAs(await factory.createUser())
      await page.goto(`${URLS.customer}/consultants/${consultant.slug}/schedule`)
      if (day!.month !== new Date().getMonth() + 1) await page.getByRole("button", { name: "Next month" }).click()
      await page.getByRole("button", { name: String(day!.date), exact: true }).click()
      await page.getByRole("button", { name: /^\d\d:\d\d [AP]M$/ }).first().click()
      return page
    }
    const first = await open()
    const second = await open()
    await first.getByRole("button", { name: "Continue" }).click()
    await first.waitForURL(/\/review/)
    await second.getByRole("button", { name: "Continue" }).click()
    await expect(second.getByText(/just booked|isn't available/)).toBeVisible()
    await expect(second).toHaveURL(/schedule/)
  })

  test("a lapsed hold goes back to the schedule, and a booking that is not yours is a 404", async ({ factory, openAs }) => {
    const consultant = await factory.anyConsultant()
    const owner = await factory.createUser()
    const lapsed = await factory.createBooking({ customer: owner, consultantId: consultant.id, holdExpiresInMs: -60_000 })
    const live = await factory.createBooking({ customer: owner, consultantId: consultant.id })

    const ownerPage = await openAs(owner)
    await ownerPage.goto(`${URLS.customer}/consultants/${consultant.slug}/review?booking=${lapsed.id}`)
    await expect(ownerPage).toHaveURL(/\/schedule/)
    await ownerPage.goto(`${URLS.customer}/consultants/${consultant.slug}/review?booking=${live.id}`)
    await expect(ownerPage.getByText("Review Appointment details")).toBeVisible()

    const stranger = await openAs(await factory.createUser())
    expect((await stranger.goto(`${URLS.customer}/consultants/${consultant.slug}/review?booking=${live.id}`))?.status()).toBe(404)
  })

  test("an unpaid booking cannot show a confirmation, and a malformed booking id is a 404", async ({ factory, openAs }) => {
    const consultant = await factory.anyConsultant()
    const customer = await factory.createUser()
    const held = await factory.createBooking({ customer, consultantId: consultant.id })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/consultants/${consultant.slug}/confirmed?booking=${held.id}`)
    await expect(page).toHaveURL(/\/review/)
    expect((await page.goto(`${URLS.customer}/consultants/${consultant.slug}/confirmed?booking=nope`))?.status()).toBe(404)
  })
})
