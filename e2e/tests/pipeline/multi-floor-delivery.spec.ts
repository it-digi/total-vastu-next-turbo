import { expect, test } from "../../fixtures"
import { WorkspacePage } from "../../pages/workspace.page"
import { storedPdf } from "../../support/pdf"

test("a two-floor order cannot be delivered until both floors are complete, then ships as one merged PDF", async ({ factory, openAs, db }) => {
  test.setTimeout(300_000)
  const generator = await factory.createGenerator()
  const order = await factory.createOrder({ status: "data_verification", generator, plans: ["pdf", "png"] })
  const page = await openAs(generator)
  const workspace = new WorkspacePage(page)
  await workspace.open(order.id)

  await test.step("floor 1 only: delivery is blocked and points at the unfinished floor", async () => {
    await workspace.completeFloor()
    await workspace.expectSaved()
    await workspace.startReportButton.click()
    await expect(page.getByText("Preparing report").first()).toBeVisible()
    await workspace.deliverButton.click()
    await expect(workspace.deliverDialog.getByText("Not started")).toBeVisible()
    await expect(workspace.deliverDialog.getByRole("button", { name: "Generate report" })).toBeDisabled()
    await workspace.deliverDialog.getByRole("button", { name: "Open" }).click()
    await workspace.planLoaded()
    await expect(page.locator("header")).toContainText("Floor 2")
  })

  await test.step("floor 2 done: delivery is enabled and produces one merged PDF", async () => {
    await workspace.completeFloor()
    await workspace.expectSaved()
    expect((await db.from("report_workspaces").select("floor_key").eq("order_id", order.id)).data).toHaveLength(2)
    await workspace.deliverButton.click()
    await expect(workspace.deliverDialog.getByText("Floor 2")).toBeVisible()
    await workspace.deliverDialog.getByRole("button", { name: "Generate report" }).click()
    await expect(workspace.deliverDialog).toBeHidden({ timeout: 240_000 })

    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("delivered")
    const { data: report } = await db.from("reports").select("pdf_path, page_count, directions_summary").eq("order_id", order.id).single()
    expect(report!.directions_summary.floors).toBe(2)
    const pdf = await storedPdf(report!.pdf_path)
    expect(pdf.pages).toBe(report!.page_count)
    expect(pdf.pages % 2, "two equal reports merged").toBe(0)
  })
})
