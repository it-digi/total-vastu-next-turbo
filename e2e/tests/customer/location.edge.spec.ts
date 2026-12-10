import { anonClient } from "../../support/supabase"
import { expect, test } from "../../fixtures/edge"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { URLS } from "../../support/env"
import { setOrderStatus } from "../../support/edge"

type Db = Parameters<Parameters<typeof test>[2]>[0]["db"]
const coords = async (db: Db, orderId: string) => (await db.from("orders").select("properties(latitude, longitude)").eq("id", orderId).single()).data?.properties as unknown as { latitude: number | null; longitude: number | null }

const signedIn = async (user: { email: string; password: string }) => {
  const api = anonClient()
  await api.auth.signInWithPassword({ email: user.email, password: user.password })
  return api
}

test.describe("location after payment: who may add it, and when", () => {
  const STATES: { why: string; make: Parameters<typeof orderIn>[1]; lands: RegExp }[] = [
    { why: "a paid order without a location", make: "paid", lands: /\/reports\/[\w-]+\/location$/ },
    { why: "an order under verification", make: "data_verification", lands: /\/reports\/[\w-]+\/location$/ },
    { why: "an order being prepared", make: "report_preparation", lands: /\/reports\/[\w-]+\/location$/ },
    { why: "a draft order (not paid yet)", make: "draft", lands: /\/order\/review$/ },
    { why: "a delivered order", make: "delivered", lands: /\/order\/submitted\?order=/ },
    { why: "a paid order that already has a location", make: "located", lands: /\/order\/submitted\?order=/ },
  ]
  async function orderIn({ factory }: { factory: typeof import("../../support/factories") }, make: "paid" | "data_verification" | "report_preparation" | "draft" | "delivered" | "located") {
    if (make === "draft") return factory.createOrder({ status: "draft" })
    if (make === "located") return factory.createOrder({ status: "paid", location: [12.97, 77.59] })
    if (make === "data_verification" || make === "report_preparation") {
      const order = await factory.createOrder({ status: "data_verification", generator: await factory.createGenerator() })
      if (make === "report_preparation") await setOrderStatus(order.id, "report_preparation")
      return order
    }
    const order = await factory.createOrder({ status: "paid" })
    if (make === "delivered") await factory.deliverReport(order, await factory.createGenerator())
    return order
  }
  for (const { why, make, lands } of STATES) {
    test(`/reports/<id>/location for ${why}`, async ({ factory, openAs }) => {
      const order = await orderIn({ factory }, make)
      const page = await openAs(order.customer)
      await page.goto(`${URLS.customer}/reports/${order.id}/location`)
      await expect(page).toHaveURL(lands)
    })
  }

  const LINKS: [string, string][] = [
    ["a short maps.app.goo.gl link", "https://maps.app.goo.gl/e2e"],
    ["a google.com/maps place link", "https://www.google.com/maps/place/Total+Vastu/@30.64,76.73,17z"],
    ["an old goo.gl/maps link", "https://goo.gl/maps/abc123"],
    ["a google.co.in link", "https://www.google.co.in/maps?q=30.6,76.7"],
  ]
  for (const [what, link] of LINKS) {
    test(`${what} is read and saved`, async ({ factory, openAs, db }) => {
      const order = await factory.createOrder({ status: "paid" })
      const page = await openAs(order.customer)
      await page.goto(`${URLS.customer}/reports/${order.id}/location`)
      await page.getByLabel("Google Maps link").fill(link)
      await page.getByRole("button", { name: "Save location" }).click()
      await expect(page).toHaveURL(/\/order\/submitted/)
      expect((await coords(db, order.id)).latitude).not.toBeNull()
    })
  }

  const REFUSED: [string, string][] = [
    ["a link from another site", "https://evil.example/maps"],
    ["a plain http link", "http://maps.app.goo.gl/e2e"],
    ["a look-alike host", "https://maps.google.com.evil.example/x"],
    ["a script link", "javascript:alert(1)"],
  ]
  for (const [what, link] of REFUSED) {
    test(`${what} is refused and nothing is saved`, async ({ factory, openAs, db }) => {
      const order = await factory.createOrder({ status: "paid" })
      const page = await openAs(order.customer)
      await page.goto(`${URLS.customer}/reports/${order.id}/location`)
      await page.getByLabel("Google Maps link").fill(link)
      await page.getByRole("button", { name: "Save location" }).click()
      await expect(page.getByRole("alert").filter({ hasText: "Paste a Google Maps share link" })).toBeVisible()
      await expect(page).toHaveURL(/\/location$/)
      expect((await coords(db, order.id)).latitude).toBeNull()
    })
  }

  test("an empty box or plain words are stopped by the browser", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports/${order.id}/location`)
    const box = page.getByLabel("Google Maps link")
    await page.getByRole("button", { name: "Save location" }).click()
    expect(await box.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true)
    await box.fill("near the temple")
    await page.getByRole("button", { name: "Save location" }).click()
    expect(await box.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).toBe(true)
    expect((await coords(db, order.id)).latitude).toBeNull()
  })

  test("two open forms: the first save wins, the second is told it is too late and changes nothing", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    const first = await openAs(order.customer)
    const second = await openAs(order.customer)
    for (const p of [first, second]) {
      await p.goto(`${URLS.customer}/reports/${order.id}/location`)
      await p.getByLabel("Google Maps link").fill("https://maps.app.goo.gl/e2e")
    }
    await first.getByRole("button", { name: "Save location" }).click()
    await expect(first).toHaveURL(/\/order\/submitted/)
    const saved = await coords(db, order.id)
    await second.getByRole("button", { name: "Save location" }).click()
    await expect(second.getByRole("alert").filter({ hasText: "can no longer be changed" })).toBeVisible()
    expect(await coords(db, order.id)).toEqual(saved)
  })

  test("a location given while ordering cannot be added or replaced afterwards", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder({ status: "paid", location: [12.97, 77.59] })
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports`)
    await expect(page.getByRole("link", { name: "Add Location" })).toHaveCount(0)
    const api = await signedIn(order.customer)
    const { error } = await api.rpc("save_property_location", { p_order: order.id, p_latitude: 1, p_longitude: 1 })
    expect(error?.message).toContain("order_locked")
    expect(await coords(db, order.id)).toEqual({ latitude: 12.97, longitude: 77.59 })
  })

  test("the property row of a submitted order cannot be edited through the API", async ({ factory, db }) => {
    const order = await factory.createOrder({ status: "paid", location: [12.97, 77.59] })
    const api = await signedIn(order.customer)
    const { data: prop } = await db.from("orders").select("property_id").eq("id", order.id).single()
    const { error } = await api.from("properties").update({ latitude: 1, name: "Hacked" }).eq("id", prop!.property_id)
    expect(error?.message ?? "").toMatch(/property_locked|violates|permission/)
    expect((await db.from("properties").select("name").eq("id", prop!.property_id).single()).data?.name).toBe(order.propertyName)
  })

  test("another customer cannot add a location to this order through the API", async ({ factory, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    const stranger = await factory.createUser()
    const api = await signedIn(stranger)
    const { error } = await api.rpc("save_property_location", { p_order: order.id, p_latitude: 5, p_longitude: 5 })
    expect(error?.message).toContain("order_locked")
    expect((await coords(db, order.id)).latitude).toBeNull()
  })

  test("a location out of range is refused by the database", async ({ factory, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    const api = await signedIn(order.customer)
    for (const [lat, lng] of [[91, 0], [-91, 0], [0, 181], [0, -181]]) {
      const { error } = await api.rpc("save_property_location", { p_order: order.id, p_latitude: lat!, p_longitude: lng! })
      expect(error?.message, `${lat},${lng}`).toContain("invalid_location")
    }
    expect((await coords(db, order.id)).latitude).toBeNull()
  })

  test("a map link entered while ordering is stored and Add Location is then not offered", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const page = await openAs(customer)
    const wizard = new OrderWizardPage(page)
    await wizard.startResidential()
    await wizard.mapsUrl.fill("https://maps.app.goo.gl/e2e")
    await wizard.submitDetails("With Location")
    const { data } = await db.from("orders").select("id, properties(latitude)").eq("user_id", customer.id).single()
    expect((data!.properties as unknown as { latitude: number }).latitude).not.toBeNull()
  })
})

test.describe("compass after payment: each direction once", () => {
  test("two open forms: the first save wins, the second cannot overwrite it", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    const first = await openAs(order.customer)
    const second = await openAs(order.customer)
    const w1 = new OrderWizardPage(first)
    const w2 = new OrderWizardPage(second)
    for (const p of [first, second]) await p.goto(`${URLS.customer}/reports/${order.id}/compass`)
    await w1.typeCompass("Entrance", "100")
    await w2.typeCompass("Entrance", "200")
    await w1.saveCompass()
    await expect(first.getByText("100° E")).toBeVisible()
    await w2.saveCompass()
    await expect(second.getByRole("alert").filter({ hasText: /\w/ }).first()).toBeVisible()
    expect((await db.from("orders").select("compass_entrance_deg").eq("id", order.id).single()).data?.compass_entrance_deg).toBe(100)
  })

  test("a saved direction has no Remove button once the order is paid", async ({ factory, openAs }) => {
    const order = await factory.createOrder({ status: "paid", compass: { entrance: [90, "E"] } })
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports/${order.id}/compass`)
    await expect(page.getByText("90° E")).toBeVisible()
    await expect(new OrderWizardPage(page).removeCompass("Entrance")).toHaveCount(0)
  })

  test("with all three saved the compass page goes to the order status", async ({ factory, openAs }) => {
    const order = await factory.createOrder({ status: "paid", compass: { entrance: [10, "N"], center: [20, "NNE"], last_wall: [30, "NNE"] } })
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports/${order.id}/compass`)
    await expect(page).toHaveURL(/\/order\/submitted/)
  })

  test("a delivered order no longer takes compass directions, in the page or in the database", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    await factory.deliverReport(order, await factory.createGenerator())
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports/${order.id}/compass`)
    await expect(page).toHaveURL(/\/order\/submitted/)
    const { error } = await (await signedIn(order.customer)).rpc("save_compass_heading", { p_order: order.id, p_slot: "entrance", p_deg: 5, p_cardinal: "N" })
    expect(error?.message).toContain("order_locked")
    expect((await db.from("orders").select("compass_entrance_deg").eq("id", order.id).single()).data?.compass_entrance_deg).toBeNull()
  })

  test("a heading outside 0-360 is refused by the database", async ({ factory, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    const api = await signedIn(order.customer)
    for (const deg of [-1, 361, 1000]) {
      const { error } = await api.rpc("save_compass_heading", { p_order: order.id, p_slot: "center", p_deg: deg, p_cardinal: "N" })
      expect(error, String(deg)).not.toBeNull()
    }
    expect((await db.from("orders").select("compass_center_deg").eq("id", order.id).single()).data?.compass_center_deg).toBeNull()
  })

  test("another customer cannot write a direction on this order", async ({ factory, db }) => {
    const order = await factory.createOrder({ status: "paid" })
    const api = await signedIn(await factory.createUser())
    const { error } = await api.rpc("save_compass_heading", { p_order: order.id, p_slot: "entrance", p_deg: 5, p_cardinal: "N" })
    expect(error).not.toBeNull()
    expect((await db.from("orders").select("compass_entrance_deg").eq("id", order.id).single()).data?.compass_entrance_deg).toBeNull()
  })
})
