import { expect, test } from "../../fixtures"
import { GeneratorQueuePage } from "../../pages/generator-queue.page"
import { WorkspacePage } from "../../pages/workspace.page"
import { URLS } from "../../support/env"
import * as factory from "../../support/factories"
import { pdfInfo, storedPdf } from "../../support/pdf"
import { admin } from "../../support/supabase"

/**
 * One customer's report from claim to consultant. The steps are one business flow where each step needs the
 * previous one's result, so they run serially and share `ctx`; every other spec is independent.
 */
test.describe.serial("report pipeline: claim → deliver → download → consultant", () => {
  test.setTimeout(240_000)

  const ctx = {} as {
    generator: factory.TestUser
    customer: factory.TestUser
    order: factory.TestOrder
    consultant: Awaited<ReturnType<typeof factory.createConsultant>>
    pdfPages: number
  }

  test.beforeAll(async () => {
    ctx.generator = await factory.createGenerator()
    ctx.customer = await factory.createUser()
    ctx.order = await factory.createOrder({ customer: ctx.customer, compass: { entrance: [180, "S"], center: [56, "NE"], last_wall: [270, "W"] } })
    ctx.consultant = await factory.createConsultant()
  })

  test("the generator claims the order: it moves to data verification and shows the customer's submission", async ({ openAs, db }) => {
    const page = await openAs(ctx.generator)
    const queue = new GeneratorQueuePage(page)
    await queue.open()
    await queue.claim(ctx.order.propertyName)
    const workspace = new WorkspacePage(page)
    await workspace.planLoaded()

    expect((await db.from("orders").select("status").eq("id", ctx.order.id).single()).data?.status).toBe("data_verification")
    expect((await db.from("order_assignments").select("role").eq("order_id", ctx.order.id)).data).toEqual([{ role: "report_generator" }])

    const panel = await workspace.openCustomerPanel()
    await expect(panel.getByText(ctx.customer.name)).toBeVisible()
    await expect(panel.getByText("Malviya Nagar, Jaipur, Rajasthan")).toBeVisible()
    await expect(panel).toContainText(/Center \(Reference\)\s*56° NE/)
    await expect(panel).toContainText(/Entrance\s*180° S/)
    await expect(panel).toContainText(/Last Wall\s*270° W/)
    const href = await panel.getByRole("link", { name: "Floor 1" }).getAttribute("href")
    expect((await page.request.get(href!)).status(), "signed URL of the private floor plan").toBe(200)
  })

  test("drawing the plan autosaves to the database and survives a reload", async ({ openAs, db }) => {
    const page = await openAs(ctx.generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(ctx.order.id)
    await workspace.completeFloor()
    await workspace.expectSaved()

    const { data } = await db.from("report_workspaces").select("floor_key, geometry").eq("order_id", ctx.order.id)
    expect(data).toHaveLength(1)
    expect(data![0]!.geometry.rooms.length).toBeGreaterThanOrEqual(4)
    expect(data![0]!.geometry.isPlotConfirmed).toBe(true)
    expect(data![0]!.geometry.upBearing).toBe(180)

    await page.reload()
    await workspace.planLoaded()
    await workspace.goTo("3. Zones & Balance")
    await expect(page.getByText("Total area")).toBeVisible()
  })

  test("verification comes first, then delivery builds the PDF and locks editing", async ({ openAs, db }) => {
    const page = await openAs(ctx.generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(ctx.order.id)

    await expect(workspace.deliverButton).toHaveCount(0) // not offered before "Data verified"
    await workspace.startReportButton.click()
    await expect(page.getByText("Preparing report").first()).toBeVisible()
    expect((await db.from("orders").select("status").eq("id", ctx.order.id).single()).data?.status).toBe("report_preparation")

    await workspace.deliverButton.click()
    await expect(workspace.deliverDialog.getByText("Floor 1")).toBeVisible()
    await workspace.deliverDialog.getByRole("textbox").fill("Entrance faces east, plot is regular.")
    await workspace.deliverDialog.getByRole("button", { name: "Deliver report" }).click()
    await expect(workspace.deliverDialog).toBeHidden({ timeout: 180_000 })
    await expect(page.getByText("This report has been delivered to the customer.").first()).toBeVisible()

    expect((await db.from("orders").select("status").eq("id", ctx.order.id).single()).data?.status).toBe("delivered")
    const { data: report } = await db.from("reports").select("current_version, pdf_path, page_count, delivered_at, directions_summary").eq("order_id", ctx.order.id).single()
    expect(report).toMatchObject({ current_version: 1, directions_summary: { source: "report_generator", floors: 1 } })
    expect(report!.delivered_at).not.toBeNull()
    const pdf = await storedPdf(report!.pdf_path)
    expect(pdf.magic).toBe("%PDF-")
    expect(pdf.pages).toBe(report!.page_count)
    expect(pdf.pages).toBeGreaterThanOrEqual(5)
    ctx.pdfPages = pdf.pages

    const { data: events } = await db.from("order_events").select("status").eq("order_id", ctx.order.id).order("id")
    expect(events?.map((e) => e.status)).toEqual(["awaiting_payment", "paid", "data_verification", "report_preparation", "delivered"]) // no review step

    await workspace.goTo("1. Geometry & Rooms")
    await expect(page.getByRole("heading", { name: "Editing is locked" })).toBeVisible()
  })

  test("the customer is notified and downloads the same PDF at once", async ({ openAs, db }) => {
    const page = await openAs(ctx.customer)
    await page.goto(`${URLS.customer}/reports`)
    const row = page.getByRole("listitem").filter({ hasText: ctx.order.propertyName })
    await expect(row.getByText("Completed")).toBeVisible()
    await page.goto(`${URLS.customer}/reports/${ctx.order.id}`)
    await expect(page.getByText("Your Vastu Report")).toBeVisible()

    const download = await page.request.get(`${URLS.customer}/reports/${ctx.order.id}/download?dl=1`)
    expect(download.status()).toBe(200)
    expect((await pdfInfo(await download.body())).pages).toBe(ctx.pdfPages)
    const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", ctx.customer.id).eq("kind", "order_delivered")
    expect(count).toBe(1)
  })

  test("a consultant sees nothing until the customer books and pays for a consultation", async ({ openAs }) => {
    const page = await openAs(ctx.consultant)
    await page.goto(`${URLS.consultant}/reports`)
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible()
    await expect(page.locator("body")).not.toContainText(ctx.customer.name)
    expect((await page.goto(`${URLS.consultant}/reports/${ctx.order.id}`))?.status()).toBe(404)
  })

  test("after the booking is paid the consultant sees the report and the same PDF", async ({ openAs, db }) => {
    // an open day for the consultant (the slots come from the database, not from the UI)
    let day: { iso: string; date: number; month: number } | undefined
    for (let d = 2; d < 14 && !day; d++) {
      const iso = new Date(Date.now() + d * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
      const { data } = await admin.rpc("available_slots", { p_consultant: ctx.consultant.consultantId, p_date: iso })
      if (data?.length) day = { iso, date: Number(iso.slice(8)), month: Number(iso.slice(5, 7)) }
    }
    expect(day, "the consultant has an open day in the next two weeks").toBeDefined()

    const customerPage = await openAs(ctx.customer)
    await customerPage.goto(`${URLS.customer}/consultants/${ctx.consultant.slug}/schedule`)
    if (day!.month !== new Date().getMonth() + 1) await customerPage.getByRole("button", { name: "Next month" }).click()
    await customerPage.getByRole("button", { name: String(day!.date), exact: true }).click()
    await customerPage.getByRole("button", { name: /^\d\d:\d\d [AP]M$/ }).first().click()
    await customerPage.getByRole("button", { name: "Continue" }).click()
    await customerPage.waitForURL(/\/review/)
    await customerPage.getByRole("button", { name: /^Pay/ }).click()
    await customerPage.waitForURL(/confirmed/)

    const { data: booking } = await db.from("bookings").select("id, status, order_id").eq("user_id", ctx.customer.id).single()
    expect(booking).toMatchObject({ status: "confirmed", order_id: ctx.order.id })

    const page = await openAs(ctx.consultant)
    await page.goto(`${URLS.consultant}/reports`)
    await page.locator("li", { hasText: ctx.customer.name }).getByRole("link", { name: "View report" }).click()
    await expect(page.getByRole("heading", { name: "Vastu Report" })).toBeVisible()
    await expect(page.locator("body")).toContainText(/Version 1/)
    await expect(page.locator("body")).toContainText(`${ctx.pdfPages} pages`)
    const href = await page.getByRole("link", { name: "Open report" }).getAttribute("href")
    const pdf = await fetch(href!)
    expect(pdf.status).toBe(200)
    expect((await pdfInfo(Buffer.from(await pdf.arrayBuffer()))).pages).toBe(ctx.pdfPages)

    await page.goto(`${URLS.consultant}/consultations/${booking!.id}`)
    await expect(page.getByRole("link", { name: "Open Vastu Report" })).toBeVisible()
  })
})
