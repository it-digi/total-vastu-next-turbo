import { expect, test } from "../../fixtures"
import { SignInPage } from "../../pages/sign-in.page"
import { URLS } from "../../support/env"
import { uniquePhone } from "../../support/factories"

test.describe("customer sign-in", () => {
  for (const [why, phone] of [["too short", "12345"], ["does not start with 6-9", "5100000060"]] as const) {
    test(`cannot request a code for a number that is ${why}`, async ({ anonymous }) => {
      const page = await anonymous()
      const signIn = new SignInPage(page, URLS.customer)
      await signIn.open()
      await signIn.phone.fill(phone)
      await expect(signIn.sendCode).toBeDisabled()
    })
  }

  test("a wrong code is explained, the right code signs in", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.requestCode(uniquePhone())
    await signIn.enterCode("000000")
    await expect(signIn.wrongCodeMessage).toBeVisible()
    await expect(page).toHaveURL(/verify/)
    await signIn.enterCode("123456")
    await expect(page).not.toHaveURL(/sign-in/)
  })

  test("protected pages send an anonymous visitor to sign-in", async ({ anonymous, factory }) => {
    const page = await anonymous()
    const order = await factory.createOrder()
    for (const path of ["/order/floor-plan", "/reports", `/reports/${order.id}`, "/account"]) {
      await page.goto(`${URLS.customer}${path}`)
      await expect(page, path).toHaveURL(/sign-in/)
    }
  })

  test("the compass AI proxy refuses anonymous callers and never reaches the service", async ({ request, ai }) => {
    const res = await request.post(`${URLS.customer}/api/compass`, { multipart: { image: { name: "compass-90.png", mimeType: "image/png", buffer: Buffer.from("x") } } })
    expect(res.status()).toBe(401)
    expect((await ai.calls()).compass).toBe(0)
  })
})
