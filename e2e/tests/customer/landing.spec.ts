import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"

test.describe("public pages", () => {
  test("the home page shows the price and its solution buttons open WhatsApp, never sign-in", async ({ anonymous }) => {
    const page = await anonymous()
    await page.goto(URLS.customer)
    await expect(page.getByRole("main")).toBeVisible()
    await expect(page.locator("#pricing")).toContainText("₹2,999")
    const cta = page.getByRole("main").getByRole("link", { name: "Get my Vastu solution" }).first()
    await expect(cta).toHaveAttribute("href", /^https:\/\/wa\.me\//)
    await expect(cta).toHaveAttribute("target", "_blank")
    const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))
    expect(hrefs.filter((h) => /^\/(sign-in|order)/.test(h))).toEqual([])
  })

  test("the consultant directory is public; an unknown consultant is a 404", async ({ anonymous }) => {
    const page = await anonymous()
    await page.goto(`${URLS.customer}/consultants`)
    await expect(page.getByRole("heading", { name: "Vastu Consultants" })).toBeVisible()
    expect((await page.goto(`${URLS.customer}/consultants/no-such-consultant`))?.status()).toBe(404)
  })

  test("an unknown page is a 404", async ({ anonymous }) => {
    const page = await anonymous()
    expect((await page.goto(`${URLS.customer}/definitely-not-a-page`))?.status()).toBe(404)
  })
})

test.describe("signed-in header", () => {
  test("the account menu shows the masked number and signs out", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports`)
    await page.getByRole("button", { name: "Account" }).or(page.locator("summary[aria-label='Account']")).click()
    await expect(page.getByText(`${customer.phone.slice(-3)}`, { exact: false }).first()).toBeVisible()
    await page.getByRole("button", { name: "Sign out" }).click()
    await expect(page).toHaveURL(`${URLS.customer}/`)
    await page.goto(`${URLS.customer}/reports`)
    await expect(page).toHaveURL(/sign-in/)
  })
})
