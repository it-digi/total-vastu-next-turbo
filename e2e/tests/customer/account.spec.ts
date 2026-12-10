import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"

test.describe("delete account", () => {
  const confirm = async (page: import("@playwright/test").Page, text: string) => {
    await page.goto(`${URLS.customer}/account`)
    await page.getByLabel("Type DELETE to confirm").fill(text)
    await page.getByRole("button", { name: "Delete my account" }).click()
  }

  test("needs the word DELETE", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    await confirm(page, "delete")
    await expect(page.getByText("Type DELETE to confirm.", { exact: true }).last()).toBeVisible()
  })

  test("is refused while a report is being prepared", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer })
    const page = await openAs(customer)
    await confirm(page, "DELETE")
    await expect(page.getByText(/You still have a report in progress/)).toBeVisible()
    expect((await db.from("profiles").select("phone").eq("id", customer.id).single()).data?.phone).toBe(`91${customer.phone}`)
  })

  test("erases the phone number, signs out and returns to the home page", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    await confirm(page, "DELETE")
    await expect(page).toHaveURL(`${URLS.customer}/`)
    expect((await db.from("profiles").select("phone").eq("id", customer.id).single()).data?.phone).not.toBe(`91${customer.phone}`)
    await page.goto(`${URLS.customer}/account`)
    await expect(page).toHaveURL(/sign-in/)
  })
})
