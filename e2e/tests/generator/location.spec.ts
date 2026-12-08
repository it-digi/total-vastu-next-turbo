import { expect, test } from "../../fixtures"
import { WorkspacePage } from "../../pages/workspace.page"

test.describe("report generator: property location", () => {
  for (const [name, location] of [["adds a missing location", undefined], ["changes the stored location", [26.9, 75.8]]] as const) {
    test(`the generator ${name}`, async ({ factory, openAs, db }) => {
      const generator = await factory.createGenerator()
      const order = await factory.createOrder({ status: "data_verification", generator, location: location ? [...location] : undefined })
      const workspace = new WorkspacePage(await openAs(generator))
      await workspace.open(order.id)

      await workspace.editLocation("not a place")
      await expect(workspace.locationError).toBeVisible()
      await workspace.editLocation("30.704600, 76.717900")
      await expect(workspace.page.getByText("Lat 30.704600, Long 76.717900")).toBeVisible()

      const { data } = await db.from("orders").select("properties(latitude, longitude)").eq("id", order.id).single()
      expect(data?.properties).toMatchObject({ latitude: 30.7046, longitude: 76.7179 })
      await workspace.page.reload()
      await expect(workspace.page.getByText("Lat 30.704600, Long 76.717900")).toBeVisible()
    })
  }

  test("a Google Maps share link is resolved by the coordinates service", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const workspace = new WorkspacePage(await openAs(generator))
    await workspace.open(order.id)
    await workspace.editLocation("https://maps.app.goo.gl/AD7qVj17CoLo6PkKA")
    await expect(workspace.page.getByText("Lat 30.647995, Long 76.738643")).toBeVisible()
  })
})
