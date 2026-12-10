import { expect, test } from "../../fixtures"
import { LocationEditorPage } from "../../pages/location-editor.page"
import { WorkspacePage } from "../../pages/workspace.page"
import { forceDelivered, setStatus, storedLocation } from "../../support/generator-edge"

const label = LocationEditorPage.label

async function arrange(factory: typeof import("../../support/factories"), openAs: (u: import("../../support/factories").TestUser) => Promise<import("@playwright/test").Page>, location?: [number, number]) {
  const generator = await factory.createGenerator()
  const order = await factory.createOrder({ status: "data_verification", generator, location })
  const page = await openAs(generator)
  const workspace = new WorkspacePage(page)
  await workspace.open(order.id)
  return { generator, order, page, workspace, location: new LocationEditorPage(page) }
}

test.describe("generator location: accepted inputs", () => {
  const VALID: [string, string, number, number][] = [
    ["decimal pair", "28.6139, 77.2090", 28.6139, 77.209],
    ["pair separated by a space", "28.6139 77.2090", 28.6139, 77.209],
    ["pair without a space after the comma", "28.6139,77.2090", 28.6139, 77.209],
    ["pair padded with spaces", "   28.6139 ,  77.2090   ", 28.6139, 77.209],
    ["southern and western hemisphere", "-33.8688, -70.6693", -33.8688, -70.6693],
    ["the equator and prime meridian", "0, 0", 0, 0],
    ["the extreme corner", "90, 180", 90, 180],
    ["the opposite corner", "-90, -180", -90, -180],
    ["degrees minutes seconds", `29°55'11.1"N 73°52'53.2"E`, 29.91975, 73.881444],
    ["degrees minutes seconds, south and west", `33°52'7.7"S 70°40'9.5"W`, -33.868806, -70.669306],
    ["an OpenStreetMap #map link", "https://www.openstreetmap.org/#map=19/28.61390/77.20900", 28.6139, 77.209],
    ["an OpenStreetMap marker link", "https://www.openstreetmap.org/?mlat=19.076090&mlon=72.877426", 19.07609, 72.877426],
    ["a Google Maps link (resolved by the coordinates service)", "https://www.google.com/maps/@29.91975,73.881444,19z", 30.647995, 76.738643],
  ]
  for (const [name, input, lat, lng] of VALID) {
    test(`${name} is saved and shown`, async ({ factory, openAs }) => {
      const { order, page, location } = await arrange(factory, openAs)
      await location.submit(input)
      await expect(location.stored).toHaveText(label(lat, lng))
      const stored = await storedLocation(order)
      expect(stored.latitude).toBeCloseTo(lat, 5)
      expect(stored.longitude).toBeCloseTo(lng, 5)
      await page.reload()
      await expect(location.stored).toHaveText(label(lat, lng)) // 0 and 0 included: zero is a location, not "no location"
    })
  }
})

test.describe("generator location: rejected inputs", () => {
  const INVALID: [string, string][] = [
    ["words", "not a place"],
    ["a latitude above 90", "91, 77"],
    ["a longitude above 180", "28, 181"],
    ["a latitude below -90", "-90.5, 10"],
    ["a single number", "28.6139"],
    ["three numbers", "1, 2, 3"],
    ["a postal address", "Malviya Nagar, Jaipur"],
    ["a website that is not a map", "https://example.com/place/@28.6,77.2"],
    ["an insecure map link", "http://maps.google.com/@28.6,77.2,10z"],
    ["a look-alike Google host", "https://google.com.evil.example/@28.6,77.2"],
    ["markup", "<script>alert(1)</script>"],
    ["only punctuation", ",,,"],
  ]
  for (const [name, input] of INVALID) {
    test(`${name} is refused with a message and nothing is stored`, async ({ factory, openAs }) => {
      const { order, page, workspace, location } = await arrange(factory, openAs, [26.9, 75.8])
      let dialog = ""
      page.on("dialog", (d) => { dialog = d.message(); void d.dismiss() })
      await location.submit(input)
      await expect(workspace.locationError).toBeVisible()
      expect(dialog).toBe("")
      expect(await storedLocation(order)).toEqual({ latitude: 26.9, longitude: 75.8 })
      await location.cancel.click()
      await expect(location.stored).toHaveText(label(26.9, 75.8)) // the old value is still what is shown
    })
  }
})

test.describe("generator location: the form", () => {
  test("Save is disabled until something is typed, and for whitespace only", async ({ factory, openAs }) => {
    const { location } = await arrange(factory, openAs)
    await location.open.click()
    await expect(location.save).toBeDisabled()
    await location.input.fill("   ")
    await expect(location.save).toBeDisabled()
    await location.input.fill("1, 2")
    await expect(location.save).toBeEnabled()
  })

  test("a stored location pre-fills the field, and Cancel leaves it untouched", async ({ factory, openAs, db }) => {
    const { order, location } = await arrange(factory, openAs, [26.9, 75.8])
    await location.open.click()
    await expect(location.input).toHaveValue("26.9, 75.8")
    await location.input.fill("1, 1")
    await location.cancel.click()
    await expect(location.input).toBeHidden()
    await expect(location.stored).toHaveText(label(26.9, 75.8))
    expect(await storedLocation(order)).toEqual({ latitude: 26.9, longitude: 75.8 })
    void db
  })

  test("an order without a location offers Add, and Edit once one is stored", async ({ factory, openAs }) => {
    const { location } = await arrange(factory, openAs)
    await expect(location.stored).toHaveCount(0)
    await expect(location.open).toHaveText("Add location")
    await location.submit("12.5, 77.25")
    await expect(location.stored).toBeVisible()
    await expect(location.open).toHaveText("Edit location")
  })

  test("the error disappears once a good value is saved", async ({ factory, openAs }) => {
    const { workspace, location } = await arrange(factory, openAs)
    await location.submit("nonsense")
    await expect(workspace.locationError).toBeVisible()
    await location.submit("12.5, 77.25")
    await expect(workspace.locationError).toHaveCount(0)
    await expect(location.stored).toHaveText(label(12.5, 77.25))
  })

  test("saving the same place twice, and then another place, keeps exactly one value", async ({ factory, openAs }) => {
    const { order, location } = await arrange(factory, openAs, [26.9, 75.8])
    await location.submit("30.1, 76.1")
    await expect(location.stored).toHaveText(label(30.1, 76.1))
    await location.submit("30.1, 76.1")
    await expect(location.stored).toHaveText(label(30.1, 76.1))
    await location.submit(`19°4'33.9"N 72°52'38.7"E`)
    await expect(location.stored).toHaveText(label(19.076083, 72.877417))
    const stored = await storedLocation(order)
    expect(stored.latitude).toBeCloseTo(19.076083, 5)
  })

  test("a saved location does not disturb the autosaved plan", async ({ factory, openAs, db }) => {
    const { order, workspace, location } = await arrange(factory, openAs)
    await workspace.expectSaved()
    const geometry = async () => (await db.from("report_workspaces").select("geometry").eq("order_id", order.id).single()).data!.geometry
    const before = await geometry()
    await location.submit("12.5, 77.25")
    await expect(location.stored).toBeVisible()
    await workspace.page.waitForTimeout(1500) // longer than the autosave delay
    expect((await geometry()).plot).toEqual(before.plot)
  })
})

test.describe("generator location: order status", () => {
  test("it can still be changed once the report is being prepared", async ({ factory, openAs }) => {
    const { order, location } = await arrange(factory, openAs, [26.9, 75.8])
    await setStatus(order, "report_preparation")
    await location.page.reload()
    await new WorkspacePage(location.page).planLoaded()
    await location.submit("12.5, 77.25")
    await expect(location.stored).toHaveText(label(12.5, 77.25))
  })

  for (const status of ["in_review", "delivered"] as const) {
    test(`a save after the order moved to ${status} says it is not open for editing and stores nothing`, async ({ factory, openAs }) => {
      const { order, workspace, location } = await arrange(factory, openAs, [26.9, 75.8])
      await workspace.expectSaved()
      if (status === "delivered") await forceDelivered(order)
      else await setStatus(order, status)
      await location.submit("12.5, 77.25")
      await expect(location.page.getByText(/isn't open for editing|assigned to this order/)).toBeVisible()
      expect(await storedLocation(order)).toEqual({ latitude: 26.9, longitude: 75.8 })
    })
  }

  test("a delivered task offers no way to edit the location", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ location: [26.9, 75.8] })
    await factory.deliverReport(order, generator)
    const page = await openAs(generator)
    const workspace = new WorkspacePage(page)
    await workspace.open(order.id)
    await workspace.goTo("1. Geometry & Rooms")
    await expect(page.getByRole("heading", { name: "Editing is locked" })).toBeVisible()
    await expect(new LocationEditorPage(page).open).toHaveCount(0)
  })

  test("a location set by the customer is visible to the generator before they touch anything", async ({ factory, openAs }) => {
    const { location } = await arrange(factory, openAs, [28.6139, 77.209])
    await expect(location.stored).toHaveText(label(28.6139, 77.209))
  })
})
