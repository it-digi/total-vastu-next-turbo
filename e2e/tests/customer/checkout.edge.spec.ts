import { expect, test } from "../../fixtures/edge"
import { ReviewPaymentPage, type PayMethod } from "../../pages/review-payment.page"
import { URLS } from "../../support/env"
import { DAY, MINUTE, setOrderStatus } from "../../support/edge"
import type { TestUser } from "../../support/factories"

const PRICE = 149_900
const FLOOR_PLAN_ALERT = "Please upload your floor plan"

/** A customer with a draft order that has `plans` floor plans, signed in on a fresh page. */
async function draft(
  { factory, openAs }: Pick<Parameters<Parameters<typeof test>[2]>[0], "factory" | "openAs">,
  plans: ("pdf" | "png")[] = ["pdf"],
) {
  const customer = await factory.createUser()
  const order = await factory.createOrder({ customer, status: "draft", plans })
  const page = await openAs(customer)
  return { customer, order, page, review: new ReviewPaymentPage(page) }
}

const paymentsOf = async (db: Parameters<Parameters<typeof test>[2]>[0]["db"], orderId: string) =>
  (await db.from("payments").select("status, amount_paise, discount_paise, method, provider, provider_payment_id, coupon_id").eq("order_id", orderId)).data ?? []

test.describe("paying: no floor-plan warning at any moment", () => {
  test("the warning never shows while paying, nor while arriving at the confirmation", async ({ factory, openAs, db }) => {
    const { order, page, review } = await draft({ factory, openAs })
    await review.recordAlerts(FLOOR_PLAN_ALERT)
    await review.open()
    await expect(review.pay).toBeEnabled()
    await expect(review.floorPlanAlert).toHaveCount(0)

    await review.pay.click()
    await expect(review.floorPlanAlert).toHaveCount(0) // right after the click
    await expect.poll(async () => { await expect(review.floorPlanAlert).toHaveCount(0); return page.url() }, { timeout: 20_000 }).toMatch(/\/order\/submitted/) // and all the way to the new page
    await expect(page.getByRole("heading", { name: "Report Request Submitted!" })).toBeVisible()
    await expect(review.floorPlanAlert).toHaveCount(0)
    expect(await review.seenAlerts()).toEqual([])
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("paid")
  })

  test("the recorder does catch the warning where it is legitimate (an order with no plan)", async ({ factory, openAs }) => {
    const { review } = await draft({ factory, openAs }, [])
    await review.recordAlerts(FLOOR_PLAN_ALERT)
    await review.open()
    await expect(review.floorPlanAlert).toBeVisible()
    expect((await review.seenAlerts()).length).toBeGreaterThan(0)
  })

  test("a slow payment keeps the page calm: Processing, no warning, then the confirmation", async ({ factory, openAs }) => {
    const { page, review } = await draft({ factory, openAs }, ["pdf", "png"])
    await review.recordAlerts(FLOOR_PLAN_ALERT)
    await review.slowPayment(2500)
    await review.open()
    await expect(review.pay).toBeEnabled()
    await review.pay.click()
    await expect(page.getByRole("button", { name: "Processing…" })).toBeDisabled()
    for (let i = 0; i < 5; i++) {
      await expect(review.floorPlanAlert).toHaveCount(0)
      await page.waitForTimeout(300)
    }
    await page.waitForURL(/\/order\/submitted/)
    await expect(review.floorPlanAlert).toHaveCount(0)
    expect(await review.seenAlerts()).toEqual([])
  })

  test("the confirmation page carries no alert at all", async ({ factory, openAs }) => {
    const { page, review } = await draft({ factory, openAs })
    await review.open()
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)
    await expect(page.getByRole("heading", { name: "Report Request Submitted!" })).toBeVisible()
    await expect(review.payAlert).toHaveCount(0)
  })

  test("going back from the confirmation to review never flashes the warning, it restarts the order", async ({ factory, openAs }) => {
    const { page, review } = await draft({ factory, openAs })
    await review.recordAlerts(FLOOR_PLAN_ALERT)
    await review.open()
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)
    await page.goBack()
    await expect(page).toHaveURL(/property-details/)
    await expect(review.floorPlanAlert).toHaveCount(0)
    expect(await review.seenAlerts()).toEqual([])
  })

  test("an order without a floor plan shows the warning, a way back, and cannot be paid", async ({ factory, openAs, db }) => {
    const { order, page, review } = await draft({ factory, openAs }, [])
    await review.open()
    await expect(review.floorPlanAlert).toBeVisible()
    await expect(review.pay).toBeDisabled()
    await expect(page.getByText("0 files uploaded")).toBeVisible()
    await review.floorPlanAlert.getByRole("link", { name: "Go back" }).click()
    await expect(page).toHaveURL(/\/order\/floor-plan/)
    expect(await paymentsOf(db, order.id)).toEqual([])
  })

  test("refreshing review with a floor plan keeps the draft and never shows the warning", async ({ factory, openAs }) => {
    const { page, review, order } = await draft({ factory, openAs }, ["pdf", "png"])
    await review.recordAlerts(FLOOR_PLAN_ALERT)
    await review.open()
    await expect(page.getByText("2 files uploaded")).toBeVisible()
    await page.reload()
    await expect(page.getByText("2 files uploaded")).toBeVisible()
    await expect(page.getByText(order.propertyName)).toBeVisible()
    await expect(review.pay).toBeEnabled()
    expect(await review.seenAlerts()).toEqual([])
  })

  test("refreshing review without a floor plan still explains why Pay is off", async ({ factory, openAs }) => {
    const { page, review } = await draft({ factory, openAs }, [])
    await review.open()
    await expect(review.floorPlanAlert).toBeVisible()
    await page.reload()
    await expect(review.floorPlanAlert).toBeVisible()
    await expect(review.pay).toBeDisabled()
  })

  test("removing the only plan on the previous step switches Pay off again", async ({ factory, openAs, db }) => {
    const { page, review, order } = await draft({ factory, openAs })
    await page.goto(`${URLS.customer}/order/floor-plan`)
    await expect(page.getByText("Upload Successful")).toBeVisible()
    await page.getByRole("button", { name: /^Remove / }).click()
    await expect(page.getByText("Upload Successful")).toBeHidden()
    await expect(page.getByRole("button", { name: "Continue to Review & Payment" })).toBeDisabled()
    await review.open()
    await expect(review.pay).toBeDisabled()
    await expect(review.floorPlanAlert).toBeVisible()
    expect((await db.from("order_files").select("id").eq("order_id", order.id)).data).toEqual([])
  })
})

test.describe("paying: the charge", () => {
  test("the report costs the listed price and, with no coupon, shows no discount line", async ({ factory, openAs }) => {
    const { page, review } = await draft({ factory, openAs })
    await review.open()
    await expect(review.pay).toHaveText("Pay ₹1,499")
    await expect(page.getByText(/^Coupon /)).toHaveCount(0)
    await expect(review.couponToggle).toHaveText("Apply Coupon")
  })

  test("UPI is selected by default", async ({ factory, openAs }) => {
    const { review } = await draft({ factory, openAs })
    await review.open()
    await expect(review.method("upi")).toBeChecked()
    await expect(review.method("card")).not.toBeChecked()
  })

  for (const method of ["upi", "card", "netbanking"] as PayMethod[]) {
    test(`pays by ${method} and records that method`, async ({ factory, openAs, db }) => {
      const { order, page, review } = await draft({ factory, openAs })
      await review.open()
      await review.choose(method)
      await expect(review.method(method)).toBeChecked()
      await review.pay.click()
      await page.waitForURL(/\/order\/submitted/)
      expect(await paymentsOf(db, order.id)).toMatchObject([{ status: "paid", method, amount_paise: PRICE }])
    })
  }

  test("without a payment gateway key the stub captures the payment, and the buyer still gets an invoice", async ({ factory, openAs, db }) => {
    const { order, page, review } = await draft({ factory, openAs })
    await review.open()
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)
    const [payment] = await paymentsOf(db, order.id)
    expect(payment).toMatchObject({ status: "paid", provider: "stub", amount_paise: PRICE })
    expect(payment!.provider_payment_id).toMatch(/^stub_/)
    const { data: invoice } = await db.from("invoices").select("id").eq("payment_id", (await db.from("payments").select("id").eq("order_id", order.id).single()).data!.id)
    expect(invoice).toHaveLength(1)
    await page.goto(`${URLS.customer}/reports/${order.id}/invoice`)
    await expect(page.getByRole("heading", { name: "Tax Invoice" })).toBeVisible()
  })

  test("three rapid clicks on Pay create one payment and one paid order", async ({ factory, openAs, db }) => {
    const { order, page, review } = await draft({ factory, openAs })
    await review.open()
    await expect(review.pay).toBeEnabled()
    await review.pay.click({ clickCount: 3, delay: 20 })
    await page.waitForURL(/\/order\/submitted/)
    expect(await paymentsOf(db, order.id)).toHaveLength(1)
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("paid")
  })

  test("clicking Pay again while a slow payment is in flight does not charge twice", async ({ factory, openAs, db }) => {
    const { order, page, review } = await draft({ factory, openAs })
    await review.slowPayment(2000)
    await review.open()
    await expect(review.pay).toBeEnabled()
    await review.pay.click()
    await expect(page.getByRole("button", { name: "Processing…" })).toBeDisabled()
    await page.getByRole("button", { name: "Processing…" }).click({ force: true })
    await page.waitForURL(/\/order\/submitted/)
    expect(await paymentsOf(db, order.id)).toHaveLength(1)
  })

  test("an order cancelled behind the customer's back cannot be paid: they are told, nothing is charged", async ({ factory, openAs, db }) => {
    const { order, page, review } = await draft({ factory, openAs })
    await review.open()
    await expect(review.pay).toBeEnabled()
    await setOrderStatus(order.id, "cancelled")
    await review.pay.click()
    await expect(review.payAlert.getByText("This order can no longer be paid")).toBeVisible()
    await expect(page).toHaveURL(/\/order\/review/)
    await expect(review.pay).toBeEnabled() // they can retry or go away
    expect(await paymentsOf(db, order.id)).toEqual([])
  })

  test("paying a second time after it was paid is refused and does not charge again", async ({ factory, openAs, db }) => {
    const { order, page, review } = await draft({ factory, openAs })
    const second = new ReviewPaymentPage(await openAs(order.customer)) // a stale tab of the same customer
    await second.open()
    await expect(second.pay).toBeEnabled()
    await review.open()
    await expect(review.pay).toBeEnabled()
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)
    await second.pay.click() // the stale tab
    await expect(second.payAlert.getByText("This order can no longer be paid")).toBeVisible()
    expect(await paymentsOf(db, order.id)).toHaveLength(1)
  })
})

test.describe("coupons", () => {
  test("a flat coupon lowers the total, is charged, and is counted as used", async ({ factory, openAs, db, coupon }) => {
    const code = await coupon({ kind: "flat", value: 49_900 })
    const { order, customer, page, review } = await draft({ factory, openAs })
    await review.open()
    await review.applyCoupon(code)
    await expect(page.getByText(`Coupon ${code}`)).toBeVisible()
    await expect(page.getByText("− ₹499")).toBeVisible()
    await expect(review.pay).toHaveText("Pay ₹1,000")
    await expect(review.couponToggle).toHaveText("Change Coupon")
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)
    expect(await paymentsOf(db, order.id)).toMatchObject([{ status: "paid", amount_paise: 100_000, discount_paise: 49_900 }])
    expect((await db.from("coupons").select("used_count").eq("code", code).single()).data?.used_count).toBe(1)
    expect((await db.from("coupon_redemptions").select("user_id").eq("user_id", customer.id)).data).toHaveLength(1)
  })

  test("a percent coupon honours its maximum discount", async ({ factory, openAs, coupon }) => {
    const code = await coupon({ kind: "percent", value: 50, maxDiscountPaise: 10_000 })
    const { page, review } = await draft({ factory, openAs })
    await review.open()
    await review.applyCoupon(code)
    await expect(page.getByText("− ₹100")).toBeVisible()
    await expect(review.pay).toHaveText("Pay ₹1,399")
  })

  test("a coupon typed in lower case is shown and applied in upper case", async ({ factory, openAs, coupon }) => {
    const code = await coupon({ kind: "flat", value: 10_000 })
    const { review } = await draft({ factory, openAs })
    await review.open()
    await review.couponToggle.click()
    await review.couponInput.pressSequentially(code.toLowerCase())
    await expect(review.couponInput).toHaveValue(code)
    await review.couponApply.click()
    await expect(review.pay).toHaveText("Pay ₹1,399")
  })

  test("a coupon pasted with spaces around it still applies", async ({ factory, openAs, coupon }) => {
    const code = await coupon({ kind: "flat", value: 10_000 })
    const { review } = await draft({ factory, openAs })
    await review.open()
    await review.applyCoupon(`  ${code.toLowerCase()}  `)
    await expect(review.pay).toHaveText("Pay ₹1,399")
  })

  const REFUSED: [string, import("../../support/edge").CouponSpec | null][] = [
    ["does not exist", null],
    ["has expired", { expiresInMs: -MINUTE }],
    ["has not started yet", { startsInMs: DAY }],
    ["was switched off", { active: false }],
    ["has been used up", { maxUses: 5, usedCount: 5 }],
    ["needs a higher order value", { minAmountPaise: PRICE + 1 }],
    ["is only for consultations", { appliesTo: ["consultation"] }],
  ]
  for (const [why, spec] of REFUSED) {
    test(`a coupon that ${why} is refused with one generic message, and the price stays`, async ({ factory, openAs, coupon }) => {
      const code = spec ? await coupon(spec) : "NOSUCHCODE1"
      const { page, review } = await draft({ factory, openAs })
      await review.open()
      await review.applyCoupon(code)
      await expect(review.payAlert.getByText("That coupon code isn't valid for this purchase.")).toBeVisible()
      await expect(review.pay).toHaveText("Pay ₹1,499")
      await expect(page.getByText(/^Coupon /)).toHaveCount(0)
    })
  }

  test("a blank coupon is ignored quietly", async ({ factory, openAs }) => {
    const { page, review } = await draft({ factory, openAs })
    await review.open()
    await review.applyCoupon("   ")
    await expect(review.payAlert).toHaveCount(0)
    await expect(review.pay).toHaveText("Pay ₹1,499")
    await expect(page.getByLabel("Coupon code")).toBeVisible()
  })

  test("the coupon box takes at most 32 characters", async ({ factory, openAs }) => {
    const { review } = await draft({ factory, openAs })
    await review.open()
    await review.couponToggle.click()
    await review.couponInput.fill("A".repeat(60))
    await expect(review.couponInput).toHaveValue("A".repeat(32))
  })

  test("a refused coupon is replaced by a good one: the error goes away", async ({ factory, openAs, coupon }) => {
    const code = await coupon({ kind: "flat", value: 20_000 })
    const { review } = await draft({ factory, openAs })
    await review.open()
    await review.applyCoupon("WRONGCODE")
    await expect(review.payAlert).toBeVisible()
    await review.applyCoupon(code)
    await expect(review.payAlert).toHaveCount(0)
    await expect(review.pay).toHaveText("Pay ₹1,299")
  })

  test("a bad coupon after a good one leaves the good discount in place, and that is what is charged", async ({ factory, openAs, db, coupon }) => {
    const code = await coupon({ kind: "flat", value: 49_900 })
    const { order, page, review } = await draft({ factory, openAs })
    await review.open()
    await review.applyCoupon(code)
    await expect(review.pay).toHaveText("Pay ₹1,000")
    await review.applyCoupon("WRONGCODE")
    await expect(review.payAlert.getByText("isn't valid")).toBeVisible()
    await expect(review.pay).toHaveText("Pay ₹1,000")
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)
    expect(await paymentsOf(db, order.id)).toMatchObject([{ amount_paise: 100_000 }])
  })

  test("refreshing the page forgets the coupon: the full price is charged", async ({ factory, openAs, db, coupon }) => {
    const code = await coupon({ kind: "flat", value: 49_900 })
    const { order, page, review } = await draft({ factory, openAs })
    await review.open()
    await review.applyCoupon(code)
    await expect(review.pay).toHaveText("Pay ₹1,000")
    await page.reload()
    await expect(review.pay).toHaveText("Pay ₹1,499")
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)
    expect(await paymentsOf(db, order.id)).toMatchObject([{ amount_paise: PRICE, discount_paise: 0 }])
  })

  test("a one-use coupon works once per customer: a second order cannot reuse it", async ({ factory, openAs, coupon }) => {
    const code = await coupon({ kind: "flat", value: 10_000, perUserLimit: 1 })
    const customer: TestUser = await factory.createUser()
    await factory.createOrder({ customer, status: "draft" })
    const page = await openAs(customer)
    const review = new ReviewPaymentPage(page)
    await review.open()
    await review.applyCoupon(code)
    await review.pay.click()
    await page.waitForURL(/\/order\/submitted/)

    await factory.createOrder({ customer, status: "draft", propertyName: "Second Villa" })
    const again = await openAs(customer)
    const review2 = new ReviewPaymentPage(again)
    await review2.open()
    await review2.applyCoupon(code)
    await expect(review2.payAlert.getByText("isn't valid")).toBeVisible()
    await expect(review2.pay).toHaveText("Pay ₹1,499")
  })

  const FREE: [string, import("../../support/edge").CouponSpec][] = [
    ["100% off", { kind: "percent", value: 100 }],
    ["a flat amount bigger than the price", { kind: "flat", value: 900_000 }],
  ]
  for (const [what, spec] of FREE) {
    test(`a coupon worth ${what} makes the report free and it can still be ordered`, async ({ factory, openAs, db, coupon }) => {
      const code = await coupon(spec)
      const { order, page, review } = await draft({ factory, openAs })
      await review.open()
      await review.applyCoupon(code)
      await expect(review.pay).toHaveText("Pay ₹0")
      await review.pay.click()
      await page.waitForURL(/\/order\/submitted/)
      expect(await paymentsOf(db, order.id)).toMatchObject([{ status: "paid", amount_paise: 0, discount_paise: PRICE }])
      expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("paid")
    })
  }
})
