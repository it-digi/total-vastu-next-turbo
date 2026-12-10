import { expect, test } from "../../fixtures/edge"
import { SignInPage } from "../../pages/sign-in.page"
import { URLS } from "../../support/env"
import { uniquePhone } from "../../support/factories"

// The customer app signs in by phone number (the staff apps use e-mail); these are the phone rules.
const NUMBERS: [string, boolean, string][] = [
  ["9876543210", true, "plain ten digits"],
  ["98765-43210", true, "with a dash, as the hint shows"],
  ["98765 43210", true, "with a space"],
  ["+919876543210", true, "with +91"],
  ["+91 9876543210", true, "with +91 and a space"],
  ["09876543210", true, "with a leading zero"],
  ["919876543210", true, "with 91 and no plus"],
  ["5876543210", false, "starting with 5"],
  ["1234567890", false, "starting with 1"],
  ["987654321", false, "nine digits"],
  ["98765432101", false, "eleven digits"],
  ["abcdefghij", false, "letters only"],
  ["98765abc10", false, "letters mixed in"],
  ["", false, "empty"],
  ["          ", false, "spaces"],
]

test.describe("customer sign-in: phone number", () => {
  for (const [input, valid, why] of NUMBERS) {
    test(`${JSON.stringify(input)} (${why}) ${valid ? "can" : "cannot"} get a code`, async ({ anonymous }) => {
      const page = await anonymous()
      const signIn = new SignInPage(page, URLS.customer)
      await signIn.open()
      await signIn.phone.fill(input)
      if (valid) await expect(signIn.sendCode).toBeEnabled()
      else await expect(signIn.sendCode).toBeDisabled()
    })
  }

  // BUG: apps/customer/components/auth/phone-sign-in.tsx:76 maxLength={14} cuts the common pasted form "+91 98765 43210" (15 characters)
  // to "+91 98765 4321", so the Send button silently stays off. The contact form cleans the same paste. Suggested fix: raise maxLength
  // (or strip non-digits on change) and keep the 10-digit rule in toE164.
  test.fixme("a number pasted as +91 98765 43210 is accepted", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.phone.fill("+91 98765 43210")
    await expect(signIn.sendCode).toBeEnabled()
  })

  test("Enter in the number box sends the code", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.phone.fill(uniquePhone())
    await page.waitForLoadState("networkidle")
    await signIn.phone.press("Enter")
    await expect(page).toHaveURL(/\/sign-in\/verify/)
  })

  test("the code page shows the number masked and the development hint", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.requestCode("9876543210")
    await page.waitForURL(/verify/)
    await expect(page.getByText("+91 •••••-••210")).toBeVisible()
    await expect(page.getByRole("note")).toContainText("123456")
  })

  const BAD_VERIFY_LINKS = ["/sign-in/verify", "/sign-in/verify?phone=", "/sign-in/verify?phone=12345", "/sign-in/verify?phone=abcdefghij", "/sign-in/verify?phone=5876543210"]
  for (const path of BAD_VERIFY_LINKS) {
    test(`${path} without a usable number goes back to the first step`, async ({ anonymous }) => {
      const page = await anonymous()
      await page.goto(`${URLS.customer}${path}`)
      await expect(page).toHaveURL(`${URLS.customer}/sign-in`)
    })
  }

  test("Verify stays off until all six digits are in", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.requestCode(uniquePhone())
    await page.waitForURL(/verify/)
    await page.waitForLoadState("networkidle")
    for (let i = 1; i <= 5; i++) await page.getByLabel(`Digit ${i}`).fill(String(i))
    await expect(signIn.verify).toBeDisabled()
    await page.getByLabel("Digit 6").fill("6")
    await expect(signIn.verify).toBeEnabled()
  })

  test("a wrong code empties the boxes, puts the cursor back on the first, and says so", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.requestCode(uniquePhone())
    await signIn.enterCode("111111")
    await expect(signIn.wrongCodeMessage).toBeVisible()
    for (let i = 1; i <= 6; i++) await expect(page.getByLabel(`Digit ${i}`)).toHaveValue("")
    await expect(page.getByLabel("Digit 1")).toBeFocused()
  })

  test("a whole code pasted into the first box fills all six", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.requestCode(uniquePhone())
    await page.waitForURL(/verify/)
    await page.waitForLoadState("networkidle")
    await page.getByLabel("Digit 1").fill("123456")
    for (const [i, d] of [..."123456"].entries()) await expect(page.getByLabel(`Digit ${i + 1}`)).toHaveValue(d)
    await signIn.verify.click()
    await expect(page).not.toHaveURL(/sign-in/)
  })

  test("letters typed into a code box are ignored", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.requestCode(uniquePhone())
    await page.waitForURL(/verify/)
    await page.waitForLoadState("networkidle")
    await page.getByLabel("Digit 1").pressSequentially("abc")
    await expect(page.getByLabel("Digit 1")).toHaveValue("")
  })

  test("Resend is off during the cooldown and the page says how long is left", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.customer)
    await signIn.open()
    await signIn.requestCode(uniquePhone())
    await page.waitForURL(/verify/)
    await expect(page.getByRole("button", { name: "Resend code" })).toBeDisabled()
    await expect(page.getByText(/Available in 00:\d\d/)).toBeVisible()
  })

  test("a first-time number gets an account and a working session", async ({ anonymous, db }) => {
    const phone = uniquePhone()
    const page = await anonymous()
    await new SignInPage(page, URLS.customer).signIn(phone)
    await expect(page).toHaveURL(/\/order\/property-type/)
    expect((await db.from("profiles").select("id").eq("phone", `91${phone}`)).data).toHaveLength(1)
    expect((await page.goto(`${URLS.customer}/reports`))?.status()).toBe(200)
  })

  test("signing in twice with the same number reuses the one account", async ({ anonymous, db }) => {
    const phone = uniquePhone()
    const first = await anonymous()
    await new SignInPage(first, URLS.customer).signIn(phone)
    const second = await anonymous()
    await new SignInPage(second, URLS.customer).signIn(phone)
    expect((await db.from("profiles").select("id").eq("phone", `91${phone}`)).data).toHaveLength(1)
  })
})
