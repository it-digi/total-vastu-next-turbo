import { expect, test } from "../../fixtures"
import { SignInPage } from "../../pages/sign-in.page"
import { URLS } from "../../support/env"

test.describe("admin app", () => {
  test("a customer's number is not offered a code", async ({ factory, anonymous }) => {
    const customer = await factory.createUser()
    const signIn = new SignInPage(await anonymous(), URLS.admin)
    await signIn.open()
    await signIn.requestCode(customer.phone)
    await expect(signIn.notRegisteredMessage).toBeVisible()
  })

  test("orders list shows a paid order", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    await page.goto(URLS.admin)
    await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible()
    await expect(page.getByRole("link", { name: order.orderNumber })).toBeVisible()
  })

  test("a role can be granted and revoked on the Staff page", async ({ factory, openAs, db }) => {
    const newcomer = await factory.createUser()
    const page = await openAs(await factory.createAdmin())
    const roles = async () => (await db.from("user_roles").select("role").eq("user_id", newcomer.id).eq("role", "report_generator")).data

    await page.goto(`${URLS.admin}/staff`)
    await page.getByPlaceholder("Mobile number").fill(newcomer.phone)
    await page.getByRole("button", { name: "Grant role" }).click()
    await expect(page.getByText("Role granted.")).toBeVisible()
    expect(await roles()).toHaveLength(1)

    const row = page.locator("li", { hasText: newcomer.phone })
    await row.getByRole("button", { name: "Revoke" }).click()
    await expect(row).toBeHidden()
    expect(await roles()).toHaveLength(0)
  })

  test("a generator is assigned to an order from the order page; there is no consultant control", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder()
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/orders/${order.id}`)
    await expect(page.getByRole("heading", { name: order.orderNumber })).toBeVisible()
    await expect(page.locator("#u-consultant")).toHaveCount(0)

    await page.locator("#u-generator").selectOption({ label: generator.name })
    await page.getByRole("button", { name: "Assign", exact: true }).click()
    await expect(page.getByText("Assigned.")).toBeVisible()
    const { data } = await db.from("order_assignments").select("user_id, role").eq("order_id", order.id)
    expect(data).toEqual([{ user_id: generator.id, role: "report_generator" }])
    await expect(page.getByText("None booked.")).toBeVisible()
  })
})
