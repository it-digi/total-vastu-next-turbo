import { expect, test } from "../../fixtures"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { HOUSE_PLAN_PDF } from "../../support/files"

const REJECTED = [
  { why: "empty", file: { name: "empty.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) }, message: "That file is empty." },
  { why: "not a PDF or image", file: { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }, message: "Please upload a PDF, JPG or PNG file." },
  { why: "over 10 MB", file: { name: "huge.png", mimeType: "image/png", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) }, message: "File is larger than 10 MB." },
]

test.describe("order: floor plan upload", () => {
  test("cannot continue before anything is uploaded", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    const wizard = new OrderWizardPage(page)
    await wizard.begin("Plan House")
    await expect(wizard.toReview).toBeDisabled()
  })

  for (const { why, file, message } of REJECTED) {
    test(`refuses a file that is ${why}, and stores nothing`, async ({ factory, openAs, db }) => {
      const customer = await factory.createUser()
      const page = await openAs(customer)
      const wizard = new OrderWizardPage(page)
      await wizard.begin("Plan House")
      await wizard.uploadFloorPlan(file)
      await expect(page.getByText(message)).toBeVisible()
      const { count } = await db.from("order_files").select("id", { count: "exact", head: true }).eq("user_id", customer.id)
      expect(count).toBe(0)
    })
  }

  test("a PDF uploads, and removing it deletes the row and the stored object", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.begin("Plan House")
    await wizard.uploadFloorPlan(HOUSE_PLAN_PDF)
    await expect(wizard.planUploaded).toBeVisible()
    const { data: order } = await db.from("orders").select("id").eq("user_id", customer.id).single()
    const folder = `${customer.id}/${order!.id}`
    expect((await db.storage.from("order-files").list(folder)).data).toHaveLength(1)

    await wizard.removePlan("house-plan.pdf")
    await expect(wizard.planUploaded).toBeHidden()
    expect((await db.storage.from("order-files").list(folder)).data).toHaveLength(0)
    const { count } = await db.from("order_files").select("id", { count: "exact", head: true }).eq("order_id", order!.id)
    expect(count).toBe(0)
  })
})
