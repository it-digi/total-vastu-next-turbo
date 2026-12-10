import { expect, test } from "../../fixtures"
import { WorkspacePage } from "../../pages/workspace.page"

test.describe("report generator: from analysis to the report", () => {
  test.setTimeout(180_000)

  test("zones are analysed, findings reviewed and the report previewed and exported as a PDF", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.completeFloor()

    // 3. Zones & Balance
    await expect(page.getByText("Total area")).toBeVisible()
    await expect(page.getByText("16-zone energy table")).toBeVisible()
    await expect(page.getByText("Resolved bearing")).toBeVisible()
    await expect(page.getByText("180.0°")).toBeVisible() // the orientation the floor was completed with

    // 4. Review & Remedies: edit a finding, it is autosaved
    await page.getByRole("button", { name: /Next: review findings/ }).click()
    await expect(page.getByRole("button", { name: "4. Review & Remedies" })).toHaveAttribute("aria-current", "step")
    await page.getByRole("button", { name: "General Practitioner Notes" }).click()
    await page.getByPlaceholder(/overall client consultation notes/).fill("Reviewed on site")
    await workspace.expectSaved()
    await expect.poll(async () => JSON.stringify((await db.from("report_workspaces").select("review").eq("order_id", order.id).single()).data?.review)).toContain("Reviewed on site")

    // 5. Report preview: the review is on the remedies page, and no items are invented
    await workspace.goTo("5. Report")
    await workspace.openReportPage("Remedies")
    await expect(page.getByText("Reviewed on site")).toBeVisible()
    await expect(page.getByText("PLACEHOLDER")).toHaveCount(0)
    await workspace.openReportPage("Deep Residential Vastu")
    await expect(page.getByText("No items were marked on this plan.")).toBeVisible()
    await workspace.goTo("3. Zones & Balance")
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120_000 }), page.getByRole("button", { name: /Download PDF report/ }).click()])
    const path = await download.path()
    const bytes = (await import("node:fs")).readFileSync(path!)
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
  })

  test("a delivered task has no Delivered button in the top bar", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder()
    await factory.deliverReport(order, generator)
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await expect(page.getByText("This report has been delivered to the customer.").first()).toBeVisible()
    await expect(workspace.header.getByText("Delivered", { exact: true })).toHaveCount(0)
  })

  test("the plan editor shows the property's stored latitude and longitude", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, location: [30.647995, 76.738643] })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await expect(page.getByTitle("Stored property location")).toHaveText("Lat 30.647995, Long 76.738643")
  })

  test("the map step shows the plot location tools and returns to the editor", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator, compass: { center: [56, "NE"] } })
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.goTo("2. Maps & Orientation")
    await expect(page.getByText("Customer Compass (Center)")).toBeVisible()
    await expect(page.getByText("124° (Top of plan)")).toBeVisible() // 56° NE -> North turned clockwise from the bottom
    await expect(page.getByPlaceholder("Lat, Lng or URL")).toBeVisible()
    await page.getByPlaceholder("Lat, Lng or URL").fill("nonsense")
    page.once("dialog", (d) => void d.accept())
    await page.getByRole("button", { name: /Locate$/ }).click()
    await page.getByRole("button", { name: /Back: Geometry/ }).click()
    await expect(page.getByRole("button", { name: "Auto Centroid" })).toBeVisible()
  })
})
