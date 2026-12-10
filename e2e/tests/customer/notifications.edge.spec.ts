import { expect, test } from "../../fixtures/edge"
import { CustomerShellPage } from "../../pages/customer-shell.page"
import { URLS } from "../../support/env"

async function openReports(page: import("@playwright/test").Page) {
  await page.goto(`${URLS.customer}/reports`)
  return new CustomerShellPage(page)
}
const readAt = async (db: Parameters<Parameters<typeof test>[2]>[0]["db"], id: string) => (await db.from("notifications").select("read_at").eq("id", id).single()).data?.read_at as string | null

test.describe("notifications: reading and read state", () => {
  test("with none, the bell has no badge and the list says all caught up", async ({ factory, openAs }) => {
    const shell = await openReports(await openAs(await factory.createUser()))
    await expect(shell.bell).toHaveAccessibleName("Notifications")
    await shell.openBell()
    await expect(shell.caughtUp).toBeVisible()
    await expect(shell.markAllRead).toHaveCount(0)
  })

  test("the badge counts unread ones and 'Mark all read' clears it for good", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const [a, b] = [await factory.createNotification(customer, { title: "First note" }), await factory.createNotification(customer, { title: "Second note" })]
    const shell = await openReports(await openAs(customer))
    await expect(shell.bell).toHaveAccessibleName("2 unread notifications")
    await shell.openBell()
    await shell.markAllRead.click()
    await expect(shell.bell).toHaveAccessibleName("Notifications")
    await expect(shell.markAllRead).toHaveCount(0)
    await expect.poll(async () => [await readAt(db, a.id), await readAt(db, b.id)].every(Boolean)).toBe(true)
    await shell.page.reload()
    await expect(shell.bell).toHaveAccessibleName("Notifications")
  })

  test("opening one notification marks only that one as read", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const first = await factory.createNotification(customer, { title: "Open me", link: "/account" })
    const other = await factory.createNotification(customer, { title: "Leave me" })
    const shell = await openReports(await openAs(customer))
    await shell.openBell()
    await shell.entry("Open me").click()
    await expect(shell.page).toHaveURL(`${URLS.customer}/account`)
    await expect.poll(() => readAt(db, first.id)).not.toBeNull()
    expect(await readAt(db, other.id)).toBeNull()
    await expect(shell.bell).toHaveAccessibleName("1 unread notifications")
  })

  test("a notification without a link is marked read and the page stays where it is", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const { data } = await db.from("notifications").insert({ user_id: customer.id, kind: "system_update", title: "No link here", body: "Just so you know", link: null }).select("id").single()
    const shell = await openReports(await openAs(customer))
    await shell.openBell()
    await shell.entry("No link here").click()
    await expect(shell.page).toHaveURL(`${URLS.customer}/reports`)
    await expect.poll(() => readAt(db, data!.id)).not.toBeNull()
  })

  test.fixme("a notification that is already read keeps its original read time when opened again", async ({ factory, openAs, db }) => {
    // BUG: apps/customer/components/notification-bell.tsx:93 calls markRead() for an already read item too, which overwrites its read_at
    // with "now". Suggested fix: `if (!n.read_at) void markRead([n.id])`.
    const customer = await factory.createUser()
    const note = await factory.createNotification(customer, { title: "Old news", link: "/account" })
    const original = "2026-01-02T03:04:05.000Z"
    await db.from("notifications").update({ read_at: original }).eq("id", note.id)
    const shell = await openReports(await openAs(customer))
    await shell.openBell()
    await shell.entry("Old news").click()
    await expect(shell.page).toHaveURL(`${URLS.customer}/account`)
    await shell.page.waitForTimeout(1000)
    expect(new Date((await readAt(db, note.id))!).toISOString()).toBe(original)
  })

  test("read state survives a refresh and a different page", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createNotification(customer, { title: "Read once" })
    const shell = await openReports(await openAs(customer))
    await shell.openBell()
    await shell.markAllRead.click()
    await shell.page.goto(`${URLS.customer}/consultants`)
    await expect(shell.bell).toHaveAccessibleName("Notifications")
  })

  test("only the newest ten are listed, newest first, and the badge caps at 9+", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    for (let i = 1; i <= 12; i++) await factory.createNotification(customer, { title: `Note ${String(i).padStart(2, "0")}` })
    const shell = await openReports(await openAs(customer))
    await expect(shell.bell).toContainText("9+")
    await shell.openBell()
    await expect(shell.entries).toHaveCount(10)
    await expect(shell.entries.first()).toContainText("Note 12")
    await expect(shell.entries.last()).toContainText("Note 03")
  })

  test.fixme("'Mark all read' marks every unread notification, also those beyond the ten shown", async ({ factory, openAs, db }) => {
    // BUG: apps/customer/components/notification-bell.tsx:80 updates only the ten loaded ids, so after a refresh the older ones come back
    // unread. Suggested fix: `update({ read_at }).eq("user_id", userId).is("read_at", null)` for "Mark all read".
    const customer = await factory.createUser()
    for (let i = 1; i <= 12; i++) await factory.createNotification(customer, { title: `Bulk ${i}` })
    const shell = await openReports(await openAs(customer))
    await shell.openBell()
    await shell.markAllRead.click()
    await expect.poll(async () => (await db.from("notifications").select("id").eq("user_id", customer.id).is("read_at", null)).data?.length).toBe(0)
    await shell.page.reload()
    await expect(shell.bell).toHaveAccessibleName("Notifications")
  })

  test("another customer's notifications never show up", async ({ factory, openAs }) => {
    const mine = await factory.createUser()
    const theirs = await factory.createUser()
    await factory.createNotification(mine, { title: "Mine alone" })
    await factory.createNotification(theirs, { title: "Theirs alone" })
    const shell = await openReports(await openAs(mine))
    await shell.openBell()
    await expect(shell.page.getByText("Mine alone")).toBeVisible()
    await expect(shell.page.getByText("Theirs alone")).toHaveCount(0)
  })

  test("markup in a notification title is shown as text", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createNotification(customer, { title: "<b>Bold</b> <img src=x onerror=alert(1)>", body: "<script>alert(2)</script>" })
    const page = await openAs(customer)
    let dialogs = 0
    page.on("dialog", (d) => { dialogs++; void d.dismiss() })
    const shell = await openReports(page)
    await shell.openBell()
    await expect(page.getByText("<b>Bold</b> <img src=x onerror=alert(1)>")).toBeVisible()
    expect(dialogs).toBe(0)
  })

  test("the list closes on Escape and on a click elsewhere", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createNotification(customer, { title: "Closable" })
    const shell = await openReports(await openAs(customer))
    await shell.openBell()
    await expect(shell.entry("Closable")).toBeVisible()
    await shell.page.keyboard.press("Escape")
    await expect(shell.entry("Closable")).toHaveCount(0)
    await shell.openBell()
    await expect(shell.entry("Closable")).toBeVisible()
    await shell.page.getByRole("heading", { name: "My Reports" }).click()
    await expect(shell.entry("Closable")).toHaveCount(0)
  })

  test("an anonymous visitor has no bell at all", async ({ anonymous }) => {
    const page = await anonymous()
    await page.goto(`${URLS.customer}/consultants`)
    await expect(new CustomerShellPage(page).bell).toHaveCount(0)
  })

  test("the bell is on every signed-in page, with the same count", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder()
    await factory.createNotification(order.customer, { title: "Everywhere" })
    const { data } = await db.from("notifications").select("id").eq("user_id", order.customer.id).is("read_at", null) // the order itself may have notified too
    const page = await openAs(order.customer)
    const shell = new CustomerShellPage(page)
    for (const path of ["/reports", "/account", "/consultants", `/order/submitted?order=${order.id}`]) {
      await page.goto(`${URLS.customer}${path}`)
      await expect(shell.bell, path).toHaveAccessibleName(`${data!.length} unread notifications`)
    }
  })
})
