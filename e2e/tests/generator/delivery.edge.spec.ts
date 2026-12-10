import { expect, test } from "../../fixtures"
import { WorkspacePage } from "../../pages/workspace.page"
import { URLS } from "../../support/env"
import { setStatus } from "../../support/generator-edge"
import { pdfInfo, storedPdf } from "../../support/pdf"

test.describe("generator delivery: the Generate report dialog", () => {
  test.setTimeout(180_000)

  test("a floor without an orientation blocks delivery, names the problem and Cancel changes nothing", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    await setStatus(order, "report_preparation")
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.expectSaved() // the AI centroid gave a plot, but nobody has set North
    await workspace.deliverButton.click()
    await expect(workspace.deliverDialog.getByText("Orientation not set")).toBeVisible()
    await expect(workspace.deliverDialog.getByRole("button", { name: "Generate report" })).toBeDisabled()
    await workspace.deliverDialog.getByRole("button", { name: "Cancel" }).click()
    await expect(workspace.deliverDialog).toBeHidden()
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("report_preparation")
    expect((await db.from("reports").select("id").eq("order_id", order.id)).data).toEqual([])
  })

  test("when the AI finds no plot the floor still cannot be delivered, and Open takes the generator back to it", async ({ factory, openAs, ai }) => {
    await ai.setCentroid("500") // no AI plot, so nothing sets the orientation either
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    await setStatus(order, "report_preparation")
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.deliverButton.click()
    await expect(workspace.deliverDialog.getByText("Orientation not set")).toBeVisible()
    await expect(workspace.deliverDialog.getByRole("button", { name: "Generate report" })).toBeDisabled()
    await workspace.deliverDialog.getByRole("button", { name: "Open" }).click()
    await expect(workspace.deliverDialog).toBeHidden()
    await expect(page.getByRole("button", { name: "Auto Centroid" })).toBeVisible() // back in the editor of that floor
  })

  test("a verification-stage order offers 'Data verified' and not 'Generate report'; preparation is the reverse", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await expect(workspace.startReportButton).toBeVisible()
    await expect(workspace.deliverButton).toHaveCount(0)
    await setStatus(order, "report_preparation")
    await page.reload()
    await workspace.planLoaded()
    await expect(workspace.deliverButton).toBeVisible()
    await expect(workspace.startReportButton).toHaveCount(0)
  })

  test("Escape-free close: the dialog's Cancel can be reopened and still lists the floor", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    await setStatus(order, "report_preparation")
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    for (let i = 0; i < 2; i++) {
      await workspace.deliverButton.click()
      await expect(workspace.deliverDialog.getByText("Floor 1")).toBeVisible()
      await workspace.deliverDialog.getByRole("button", { name: "Cancel" }).click()
      await expect(workspace.deliverDialog).toBeHidden()
    }
  })
})

test.describe("generator delivery: submitting the report", () => {
  test.setTimeout(300_000)

  test("without a note it still delivers a real PDF that the customer downloads, and the task locks", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    await setStatus(order, "report_preparation")
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.completeFloor()
    await workspace.expectSaved()

    await workspace.deliverButton.click()
    await expect(workspace.deliverDialog.getByRole("textbox")).toHaveValue("")
    await workspace.deliverDialog.getByRole("button", { name: "Generate report" }).click()
    await expect(workspace.deliverDialog).toBeHidden({ timeout: 240_000 })
    await expect(page.getByText("This report has been delivered to the customer.").first()).toBeVisible()

    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("delivered")
    const { data: report } = await db.from("reports").select("pdf_path, page_count, delivered_at, current_version").eq("order_id", order.id).single()
    expect(report!.delivered_at).not.toBeNull()
    expect(report!.current_version).toBe(1)
    const stored = await storedPdf(report!.pdf_path)
    expect(stored.magic).toBe("%PDF-")
    expect(stored.pages).toBe(report!.page_count)

    const customer = await openAs(order.customer)
    const download = await customer.request.get(`${URLS.customer}/reports/${order.id}/download?dl=1`)
    expect(download.status()).toBe(200)
    expect((await pdfInfo(await download.body())).pages).toBe(stored.pages)
    const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", order.customer.id).eq("kind", "order_delivered")
    expect(count).toBe(1)

    await page.reload()
    await workspace.planLoaded()
    await expect(workspace.deliverButton).toHaveCount(0)
    await workspace.goTo("1. Geometry & Rooms")
    await expect(page.getByRole("heading", { name: "Editing is locked" })).toBeVisible()
  })

  test("a note with accents and emoji is kept as typed, trimmed", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, plans: ["png"] })
    await setStatus(order, "report_preparation")
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.completeFloor()
    await workspace.expectSaved()

    await workspace.deliverButton.click()
    await workspace.deliverDialog.getByRole("textbox").fill("   Plot is irregular – उत्तर दिशा ✓   ")
    await workspace.deliverDialog.getByRole("button", { name: "Generate report" }).click()
    await expect(workspace.deliverDialog).toBeHidden({ timeout: 240_000 })

    const { data: events } = await db.from("order_events").select("status, note").eq("order_id", order.id).eq("status", "delivered")
    expect(events?.map((e) => e.note)).toContain("Plot is irregular – उत्तर दिशा ✓")
    const { count } = await db.from("report_versions").select("id", { count: "exact", head: true }).eq("report_id", (await db.from("reports").select("id").eq("order_id", order.id).single()).data!.id)
    expect(count).toBe(1)
  })
})
