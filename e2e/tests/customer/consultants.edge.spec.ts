import { randomUUID } from "node:crypto"
import { expect, test } from "../../fixtures/edge"
import { ReviewPaymentPage } from "../../pages/review-payment.page"
import { SchedulePage } from "../../pages/schedule.page"
import { URLS } from "../../support/env"
import { createBookingSafely, firstOpenDay, twoConsultants } from "../../support/edge"

const base = (slug: string) => `${URLS.customer}/consultants/${slug}`

test.describe("consultants: who can see what", () => {
  test("the directory and a profile are public, and a profile leads to the schedule", async ({ anonymous, factory }) => {
    const c = await factory.anyConsultant()
    const page = await anonymous()
    await page.goto(base(c.slug))
    await expect(page.getByRole("heading", { level: 1, name: c.name })).toBeVisible()
    await expect(page.getByRole("link", { name: /Book a Session/ })).toHaveAttribute("href", `/consultants/${c.slug}/schedule`)
  })

  for (const sub of ["schedule", "review?booking=" + randomUUID(), "confirmed?booking=" + randomUUID()]) {
    test(`/consultants/<slug>/${sub.split("?")[0]} asks a visitor to sign in first`, async ({ anonymous, factory }) => {
      const c = await factory.anyConsultant()
      const page = await anonymous()
      await page.goto(`${base(c.slug)}/${sub}`)
      await expect(page).toHaveURL(/\/sign-in\?next=/)
    })
  }

  for (const sub of ["", "/schedule", "/review?booking=" + randomUUID(), "/confirmed?booking=" + randomUUID()]) {
    test(`an unknown consultant at ${sub.split("?")[0] || "/"} is a 404`, async ({ factory, openAs }) => {
      const page = await openAs(await factory.createUser())
      expect((await page.goto(`${base("no-such-consultant")}${sub}`))?.status()).toBe(404)
    })
  }

  test("review without a booking, or with a malformed one, goes back to the schedule", async ({ factory, openAs }) => {
    const c = await factory.anyConsultant()
    const page = await openAs(await factory.createUser())
    for (const query of ["", "?booking=", "?booking=not-a-uuid"]) {
      await page.goto(`${base(c.slug)}/review${query}`)
      await expect(page, query).toHaveURL(/\/schedule$/)
    }
  })

  test("a booking of another consultant cannot be shown under this consultant's address", async ({ factory, openAs }) => {
    const [a, b] = await twoConsultants()
    const customer = await factory.createUser()
    const booking = await createBookingSafely({ customer, consultantId: a!.id })
    const page = await openAs(customer)
    expect((await page.goto(`${base(b!.slug)}/review?booking=${booking.id}`))?.status()).toBe(404)
  })

  test("a confirmed booking opened on the review address goes to its confirmation", async ({ factory, openAs }) => {
    const c = await factory.anyConsultant()
    const customer = await factory.createUser()
    const booking = await createBookingSafely({ customer, consultantId: c.id, status: "confirmed" })
    const page = await openAs(customer)
    await page.goto(`${base(c.slug)}/review?booking=${booking.id}`)
    await expect(page).toHaveURL(new RegExp(`/confirmed\\?booking=${booking.id}`))
    await expect(page.getByRole("heading", { name: "Booking Confirmed!" })).toBeVisible()
    await expect(page.getByText("Online (Video Call)")).toBeVisible()
  })

  test("a stranger cannot open someone else's confirmation", async ({ factory, openAs }) => {
    const c = await factory.anyConsultant()
    const booking = await createBookingSafely({ customer: await factory.createUser(), consultantId: c.id, status: "confirmed" })
    const stranger = await openAs(await factory.createUser())
    expect((await stranger.goto(`${base(c.slug)}/confirmed?booking=${booking.id}`))?.status()).toBe(404)
  })
})

test.describe("consultants: the calendar", () => {
  test("earlier days and the previous month are switched off, Continue waits for a slot", async ({ factory, openAs }) => {
    const c = await factory.anyConsultant()
    const page = await openAs(await factory.createUser())
    const schedule = new SchedulePage(page)
    await schedule.open(c.slug)
    await expect(page.getByRole("button", { name: "Previous month" })).toBeDisabled()
    await expect(schedule.continueButton).toBeDisabled()
    await expect(page.getByText("Select a date to see available times.")).toBeVisible()
    const today = new Date().getDate()
    if (today > 1) await expect(schedule.day(1)).toBeDisabled()
  })

  test("choosing another day forgets the chosen time", async ({ factory, openAs }) => {
    const c = await factory.anyConsultant()
    const day = await firstOpenDay(c.id)
    const page = await openAs(await factory.createUser())
    const schedule = new SchedulePage(page)
    await schedule.open(c.slug)
    if (day.month !== new Date().getMonth() + 1) await schedule.nextMonth.click()
    await schedule.day(day.date).click()
    await schedule.pickSlot(0)
    await expect(schedule.continueButton).toBeEnabled()
    const other = day.date + 1 <= 28 ? day.date + 1 : day.date - 1
    await schedule.day(other).click()
    await expect(schedule.continueButton).toBeDisabled()
  })

  test("a time someone else already holds is not offered", async ({ factory, openAs, db }) => {
    const c = await factory.anyConsultant()
    const day = await firstOpenDay(c.id)
    const taken = new Date(day.slots[0]!)
    await db.from("bookings").insert({ user_id: (await factory.createUser()).id, consultant_id: c.id, starts_at: taken.toISOString(), ends_at: new Date(taken.getTime() + 45 * 60_000).toISOString(), status: "pending_payment", fee_paise: 150000, hold_expires_at: new Date(Date.now() + 600_000).toISOString() })
    const page = await openAs(await factory.createUser())
    const schedule = new SchedulePage(page)
    await schedule.open(c.slug)
    if (day.month !== new Date().getMonth() + 1) await schedule.nextMonth.click()
    await schedule.day(day.date).click()
    await expect(schedule.slots.first()).toBeVisible()
    expect(await schedule.slots.count()).toBe(day.slots.length - 1)
  })

  test("a customer with three unpaid holds cannot take a fourth", async ({ factory, openAs, db }) => {
    const c = await factory.anyConsultant()
    const day = await firstOpenDay(c.id)
    const customer = await factory.createUser()
    for (let i = 0; i < 3; i++) await createBookingSafely({ customer, consultantId: c.id })
    const page = await openAs(customer)
    const schedule = new SchedulePage(page)
    await schedule.open(c.slug)
    if (day.month !== new Date().getMonth() + 1) await schedule.nextMonth.click()
    await schedule.day(day.date).click()
    await schedule.pickSlot(0)
    await schedule.continueButton.click()
    await expect(schedule.error.getByText("You have several unpaid bookings.")).toBeVisible()
    await expect(page).toHaveURL(/\/schedule$/)
    expect((await db.from("bookings").select("id").eq("user_id", customer.id)).data).toHaveLength(3)
  })

  test("a double click on Continue holds the slot once", async ({ factory, openAs, db }) => {
    const c = await factory.anyConsultant()
    const day = await firstOpenDay(c.id)
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const schedule = new SchedulePage(page)
    await schedule.open(c.slug)
    if (day.month !== new Date().getMonth() + 1) await schedule.nextMonth.click()
    await schedule.day(day.date).click()
    await schedule.pickSlot(0)
    await schedule.continueButton.dblclick()
    await page.waitForURL(/\/review/)
    expect((await db.from("bookings").select("id").eq("user_id", customer.id)).data).toHaveLength(1)
  })
})

test.describe("consultants: paying for a session", () => {
  async function held(
    { factory, openAs }: Pick<Parameters<Parameters<typeof test>[2]>[0], "factory" | "openAs">,
    holdExpiresInMs?: number,
  ) {
    const c = await factory.anyConsultant()
    const customer = await factory.createUser()
    const booking = await createBookingSafely({ customer, consultantId: c.id, holdExpiresInMs })
    const page = await openAs(customer)
    await page.goto(`${base(c.slug)}/review?booking=${booking.id}`)
    return { c, customer, booking, page, review: new ReviewPaymentPage(page) }
  }

  test("the review shows the hold countdown, the session fee and who it is with", async ({ factory, openAs }) => {
    const { c, page, review } = await held({ factory, openAs })
    await expect(page.getByText(c.name)).toBeVisible()
    await expect(page.getByText(/Slot held for you for \d\d:\d\d\./)).toBeVisible()
    await expect(review.pay).toHaveText("Pay ₹1,500")
    await expect(page.getByText("Session Fee")).toBeVisible()
  })

  test("a double click on Pay charges once and confirms the booking", async ({ factory, openAs, db }) => {
    const { booking, page, review } = await held({ factory, openAs })
    await expect(review.pay).toBeEnabled()
    await review.pay.dblclick()
    await page.waitForURL(/\/confirmed/)
    expect((await db.from("payments").select("status, purpose, amount_paise").eq("booking_id", booking.id)).data).toEqual([{ status: "paid", purpose: "consultation", amount_paise: 150000 }])
    expect((await db.from("bookings").select("status").eq("id", booking.id).single()).data?.status).toBe("confirmed")
  })

  test("a hold that lapses while the page is open switches Pay off and offers a new time", async ({ factory, openAs }) => {
    const { page, review } = await held({ factory, openAs }, 4000)
    await expect(page.getByText("Your slot hold expired.")).toBeVisible({ timeout: 15_000 })
    await expect(review.pay).toBeDisabled()
    await expect(page.getByRole("link", { name: "Choose a time again" })).toBeVisible()
  })

  test("a hold that lapsed behind the page's back cannot be paid: the customer is told, nothing is charged", async ({ factory, openAs, db }) => {
    const { booking, page, review } = await held({ factory, openAs })
    await expect(review.pay).toBeEnabled()
    await db.from("bookings").update({ hold_expires_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", booking.id)
    await review.pay.click()
    await expect(review.payAlert.getByText("Your slot hold has expired")).toBeVisible()
    await expect(page).toHaveURL(/\/review/)
    expect((await db.from("payments").select("id").eq("booking_id", booking.id)).data).toEqual([])
  })

  test("a coupon for consultations lowers the session fee and is charged", async ({ factory, openAs, db, coupon }) => {
    const code = await coupon({ kind: "flat", value: 10_000, appliesTo: ["consultation"] })
    const { booking, page, review } = await held({ factory, openAs })
    await review.applyCoupon(code)
    await expect(review.pay).toHaveText("Pay ₹1,400")
    await review.pay.click()
    await page.waitForURL(/\/confirmed/)
    expect((await db.from("payments").select("amount_paise, discount_paise").eq("booking_id", booking.id)).data).toEqual([{ amount_paise: 140000, discount_paise: 10000 }])
  })

  test("a coupon that is only for reports is refused on a session", async ({ factory, openAs, coupon }) => {
    const code = await coupon({ kind: "flat", value: 10_000, appliesTo: ["report_order"] })
    const { review } = await held({ factory, openAs })
    await review.applyCoupon(code)
    await expect(review.payAlert.getByText("isn't valid")).toBeVisible()
    await expect(review.pay).toHaveText("Pay ₹1,500")
  })

  test("after paying, the review address of the same booking leads to the confirmation, not to a second payment", async ({ factory, openAs, db }) => {
    const { c, booking, page, review } = await held({ factory, openAs })
    await review.pay.click()
    await page.waitForURL(/\/confirmed/)
    await page.goto(`${base(c.slug)}/review?booking=${booking.id}`)
    await expect(page).toHaveURL(/\/confirmed/)
    expect((await db.from("payments").select("id").eq("booking_id", booking.id)).data).toHaveLength(1)
  })

  test("refreshing the review keeps the hold and the price", async ({ factory, openAs }) => {
    const { page, review } = await held({ factory, openAs })
    await page.reload()
    await expect(review.pay).toHaveText("Pay ₹1,500")
    await expect(page.getByText(/Slot held for you for/)).toBeVisible()
  })
})
