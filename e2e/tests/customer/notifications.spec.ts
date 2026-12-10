import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"

test.describe("notifications", () => {
  test("an unread notification shows in the bell, opens its link and is marked read", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const note = await factory.createNotification(customer, { title: "Your report is ready", link: "/reports" })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/consultants`)
    await page.getByRole("button", { name: "1 unread notifications" }).click()
    await page.getByRole("button", { name: /Your report is ready/ }).click()
    await expect(page).toHaveURL(`${URLS.customer}/reports`)
    await expect.poll(async () => (await db.from("notifications").select("read_at").eq("id", note.id).single()).data?.read_at).not.toBeNull()
  })

  test("a notification that arrives while the page is open appears without a reload, and 'mark all read' clears the count", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/consultants`)
    await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible()
    await page.waitForEvent("websocket").catch(() => undefined) // realtime channel opens after hydration
    await page.waitForTimeout(2000) // ...and needs a moment to subscribe before it can hear an insert
    await factory.createNotification(customer, { title: "Live one" })
    await expect(page.getByRole("button", { name: "1 unread notifications" })).toBeVisible({ timeout: 20_000 })
    await page.getByRole("button", { name: "1 unread notifications" }).click()
    await page.getByRole("button", { name: "Mark all read" }).click()
    await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible()
    await expect.poll(async () => (await db.from("notifications").select("read_at").eq("user_id", customer.id)).data?.[0]?.read_at).not.toBeNull()
  })
})
