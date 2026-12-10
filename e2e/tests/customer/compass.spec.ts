import type { Page } from "@playwright/test"
import { expect, test as base } from "../../fixtures"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import type { TestFile } from "../../pages/types"
import { TINY_PNG } from "../../support/files"

/** The AI mock reads the file NAME (see support/ai-mock-server.mjs). */
const image = (name: string): TestFile => ({ name, mimeType: "image/png", buffer: TINY_PNG })

const BAD_ANSWERS = [
  { why: "heading above 360", file: "compass-400.png" },
  { why: "negative heading", file: "compass--20.png" },
  { why: "answer without a heading", file: "compass-null.png" },
  { why: "answer that is not JSON", file: "compass-garbage.png" },
  { why: "service error (500)", file: "compass-500.png" },
  { why: "image the service cannot read (422)", file: "compass-422.png" },
]

type FloorPlanStep = { page: Page; wizard: OrderWizardPage; storedEntrance: () => Promise<Record<string, unknown> | null> }

/** A signed-in customer with a draft order, standing on the floor-plan step. */
const test = base.extend<{ step: FloorPlanStep }>({
  step: async ({ factory, openAs, db }, use) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.begin("Compass House")
    const { data } = await db.from("orders").select("id").eq("user_id", customer.id).single()
    const storedEntrance = async () =>
      (await db.from("orders").select("compass_entrance_deg, compass_entrance_cardinal").eq("id", data!.id).single()).data
    await use({ page, wizard, storedEntrance })
  },
})

test.describe("order: compass readings", () => {
  for (const { why, file } of BAD_ANSWERS) {
    test(`a ${why} leaves the slot empty and stores nothing`, async ({ step }) => {
      await step.wizard.uploadCompass("Entrance", image(file))
      await expect(step.wizard.alerts.first()).toBeVisible()
      await expect(step.wizard.readings).toHaveCount(0)
      expect(await step.storedEntrance()).toEqual({ compass_entrance_deg: null, compass_entrance_cardinal: null })
    })
  }

  test("a file that is not an image is stopped before the AI service", async ({ step, ai }) => {
    await step.wizard.uploadCompass("Entrance", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") })
    await expect(step.page.getByText("Please upload a JPG or PNG image of your compass.")).toBeVisible()
    expect((await ai.calls()).compass).toBe(0)
  })

  test("readings survive a reload, and missing ones do not block a floor plan", async ({ step }) => {
    const { page, wizard } = step
    await wizard.uploadCompass("Entrance", image("compass-100-E.png"))
    await wizard.uploadCompass("Center", image("compass-200.png"))
    await expect(page.getByText("200°")).toBeVisible()
    await expect(wizard.toReview).toBeDisabled() // no floor plan yet
    await wizard.uploadFloorPlan(image("plan.png"))
    await expect(wizard.toReview).toBeEnabled() // Last Wall is still empty
    await page.reload()
    await expect(page.getByText("100° E")).toBeVisible()
    await expect(page.getByText("200°")).toBeVisible()
  })

  test("a typed heading is stored with its direction letters, and nothing above 360 can be typed", async ({ step }) => {
    const { page, wizard, storedEntrance } = step
    await page.getByRole("button", { name: "Enter Manually" }).click()
    await wizard.degreesInput("Center").pressSequentially("361")
    await expect(wizard.degreesInput("Center")).toHaveValue("36")

    await wizard.typeCompass("Entrance", "225")
    await wizard.saveCompass()
    await expect(page.getByText("225° SW")).toBeVisible()
    expect(await storedEntrance()).toEqual({ compass_entrance_deg: 225, compass_entrance_cardinal: "SW" })
  })

  test("a remove that fails to save keeps the reading visible; a successful one clears the database", async ({ step }) => {
    const { page, wizard } = step
    await wizard.uploadCompass("Entrance", image("compass-100-E.png"))
    await expect(wizard.readings).toHaveCount(1)

    await page.route("**/rest/v1/rpc/save_compass_heading", (route) => route.abort())
    await wizard.removeCompass("Entrance").click()
    await expect.poll(async () => (await step.storedEntrance())?.compass_entrance_deg).toBe(100)
    await expect(wizard.readings).toHaveCount(1)

    await page.unroute("**/rest/v1/rpc/save_compass_heading")
    await wizard.removeCompass("Entrance").click()
    await expect(wizard.readings).toHaveCount(0)
    expect((await step.storedEntrance())?.compass_entrance_deg).toBeNull()
  })
})
