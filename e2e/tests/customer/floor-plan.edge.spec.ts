import { expect, test } from "../../fixtures/edge"
import { OrderWizardPage } from "../../pages/order-wizard.page"
import { URLS } from "../../support/env"
import { setOrderStatus } from "../../support/edge"
import { TINY_PNG } from "../../support/files"

type Db = Parameters<Parameters<typeof test>[2]>[0]["db"]
const planRows = async (db: Db, orderId: string) =>
  (await db.from("order_files").select("file_name, size_bytes, mime_type, storage_path").eq("order_id", orderId).eq("kind", "floor_plan").order("created_at")).data ?? []

async function onFloorPlanStep(
  { factory, openAs }: Pick<Parameters<Parameters<typeof test>[2]>[0], "factory" | "openAs">,
  plans: ("pdf" | "png")[] = [],
) {
  const customer = await factory.createUser()
  const order = await factory.createOrder({ customer, status: "draft", plans })
  const page = await openAs(customer)
  await page.goto(`${URLS.customer}/order/floor-plan`)
  const wizard = new OrderWizardPage(page)
  await expect(wizard.toReview).toBeVisible()
  // the draft loads after the page is shown: act only once it is there (an upload before that has no order to attach to)
  await expect(page.getByText("Upload Successful")).toHaveCount(plans.length)
  await page.waitForLoadState("networkidle")
  return { customer, order, page, wizard }
}

test.describe("floor plans: the five-file limit", () => {
  test("a sixth plan is refused with a message, and nothing extra is stored", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png", "png", "png", "png", "png"])
    await expect(page.getByText("Upload Successful")).toHaveCount(5)
    await wizard.uploadFloorPlan({ name: "sixth.png", mimeType: "image/png", buffer: Buffer.alloc(120, 4) })
    await expect(page.getByText("You can upload up to 5 floor plans.")).toBeVisible()
    await expect(page.getByText("Upload Successful")).toHaveCount(5)
    await expect(page.getByText("sixth.png")).toHaveCount(0)
    expect(await planRows(db, order.id)).toHaveLength(5)
    const stored = (await db.storage.from("order-files").list(`${order.customer.id}/${order.id}`)).data ?? []
    expect(stored.filter((o) => o.name.startsWith("floor_plan-sixth"))).toEqual([])
    expect(stored).toHaveLength(5) // the rejected upload did not leave a file behind
  })

  test("two uploads fill the last slots, the next one is refused", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png", "png", "png"])
    for (const n of [4, 5]) {
      await wizard.uploadFloorPlan({ name: `extra-${n}.png`, mimeType: "image/png", buffer: Buffer.alloc(100 + n, n) })
      await expect(page.getByText(`extra-${n}.png`)).toBeVisible()
    }
    await expect(page.getByText("Upload Successful")).toHaveCount(5)
    await wizard.uploadFloorPlan({ name: "extra-6.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(100, 6) })
    await expect(page.getByText("You can upload up to 5 floor plans.")).toBeVisible()
    expect(await planRows(db, order.id)).toHaveLength(5)
  })

  test("removing one of five makes room for another", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png", "png", "png", "png", "png"])
    await page.getByRole("button", { name: /^Remove floor-2\.png$/ }).click()
    await expect(page.getByText("Upload Successful")).toHaveCount(4)
    await wizard.uploadFloorPlan({ name: "replacement.png", mimeType: "image/png", buffer: Buffer.alloc(90, 9) })
    await expect(page.getByText("replacement.png")).toBeVisible()
    expect((await planRows(db, order.id)).map((r) => r.file_name)).toContain("replacement.png")
    expect(await planRows(db, order.id)).toHaveLength(5)
  })
})

test.describe("floor plans: files that are not accepted", () => {
  const WRONG_TYPES = [
    ["image/gif", "plan.gif"],
    ["image/svg+xml", "plan.svg"],
    ["application/zip", "plan.zip"],
    ["text/html", "plan.pdf"],
    ["application/msword", "plan.doc"],
    ["video/mp4", "plan.mp4"],
    ["", "no-type"],
  ] as const
  for (const [mimeType, name] of WRONG_TYPES) {
    test(`${mimeType || "a file without a type"} (${name}) is refused and nothing is stored`, async ({ factory, openAs, db }) => {
      const { order, page, wizard } = await onFloorPlanStep({ factory, openAs })
      await wizard.uploadFloorPlan({ name, mimeType, buffer: Buffer.alloc(64, 7) })
      await expect(page.getByText("Please upload a PDF, JPG or PNG file.")).toBeVisible()
      expect(await planRows(db, order.id)).toEqual([])
      await expect(wizard.toReview).toBeDisabled()
    })
  }

  test("the error from a refused file goes away after the next good upload", async ({ factory, openAs }) => {
    const { page, wizard } = await onFloorPlanStep({ factory, openAs })
    await wizard.uploadFloorPlan({ name: "plan.gif", mimeType: "image/gif", buffer: Buffer.alloc(64, 7) })
    await expect(page.getByText("Please upload a PDF, JPG or PNG file.")).toBeVisible()
    await wizard.uploadFloorPlan({ name: "plan.png", mimeType: "image/png", buffer: TINY_PNG })
    await expect(wizard.planUploaded).toBeVisible()
    await expect(page.getByText("Please upload a PDF, JPG or PNG file.")).toHaveCount(0)
  })

  const ACCEPTED = [
    { why: "exactly 10 MB", file: { name: "ten.png", mimeType: "image/png", buffer: Buffer.alloc(10 * 1024 * 1024, 1) } },
    { why: "one byte", file: { name: "tiny.png", mimeType: "image/png", buffer: Buffer.alloc(1, 1) } },
    { why: "a JPEG", file: { name: "plan.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(300, 2) } },
    { why: "a WebP", file: { name: "plan.webp", mimeType: "image/webp", buffer: Buffer.alloc(300, 2) } },
    { why: "a PDF", file: { name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(300, 2) } },
  ]
  for (const { why, file } of ACCEPTED) {
    test(`${why} is accepted and stored with its size and type`, async ({ factory, openAs, db }) => {
      const { order, page, wizard } = await onFloorPlanStep({ factory, openAs })
      await wizard.uploadFloorPlan(file)
      await expect(page.getByText(file.name)).toBeVisible({ timeout: 60_000 })
      expect(await planRows(db, order.id)).toMatchObject([{ file_name: file.name, size_bytes: file.buffer.length, mime_type: file.mimeType }])
    })
  }

  test("a file name of 300 characters is cut to 255 so the order still saves", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs })
    const name = `${"n".repeat(296)}.png`
    await wizard.uploadFloorPlan({ name, mimeType: "image/png", buffer: Buffer.alloc(80, 5) })
    await expect(wizard.planUploaded).toBeVisible()
    const [row] = await planRows(db, order.id)
    expect(row!.file_name).toHaveLength(255)
  })

  test("the same file twice is kept twice", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs })
    const file = { name: "same.png", mimeType: "image/png", buffer: Buffer.alloc(77, 8) }
    await wizard.uploadFloorPlan(file)
    await expect(page.getByText("Upload Successful")).toHaveCount(1)
    await wizard.uploadFloorPlan(file)
    await expect(page.getByText("Upload Successful")).toHaveCount(2)
    const rows = await planRows(db, order.id)
    expect(rows).toHaveLength(2)
    expect(new Set(rows.map((r) => r.storage_path)).size).toBe(2)
  })
})

test.describe("floor plans: removing", () => {
  test("removing one of two keeps the other, in the page and in storage", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png", "pdf"])
    const before = await planRows(db, order.id)
    await wizard.removePlan("floor-1.png")
    await expect(page.getByText("Upload Successful")).toHaveCount(1)
    await expect(wizard.toReview).toBeEnabled()
    const after = await planRows(db, order.id)
    expect(after.map((r) => r.file_name)).toEqual(["floor-2.pdf"])
    const left = (await db.storage.from("order-files").list(`${order.customer.id}/${order.id}`)).data ?? []
    expect(left).toHaveLength(1)
    expect(before).toHaveLength(2)
  })

  test("removing the last plan switches Continue off and brings the big upload button back", async ({ factory, openAs }) => {
    const { page, wizard } = await onFloorPlanStep({ factory, openAs }, ["pdf"])
    await wizard.removePlan("floor-1.pdf")
    await expect(wizard.toReview).toBeDisabled()
    await expect(page.getByRole("button", { name: /Upload Floor Plan/ })).toBeVisible()
  })

  test("a removal stays removed after a refresh", async ({ factory, openAs }) => {
    const { page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png", "png"])
    await wizard.removePlan("floor-2.png")
    await expect(page.getByText("Upload Successful")).toHaveCount(1)
    await page.reload()
    await expect(page.getByText("Upload Successful")).toHaveCount(1)
    await expect(page.getByText("floor-2.png")).toHaveCount(0)
  })

  test("Continue leads to a review that counts the files", async ({ factory, openAs }) => {
    const { page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png", "pdf", "png"])
    await wizard.toReview.click()
    await expect(page).toHaveURL(/\/order\/review/)
    await expect(page.getByText("3 files uploaded")).toBeVisible()
  })

  test("the order was paid in another tab: a new upload is refused and nothing changes", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png"])
    await setOrderStatus(order.id, "paid")
    await wizard.uploadFloorPlan({ name: "late.png", mimeType: "image/png", buffer: Buffer.alloc(70, 6) })
    await expect(page.getByRole("alert").filter({ hasText: /Upload failed/ })).toBeVisible()
    expect((await planRows(db, order.id)).map((r) => r.file_name)).toEqual(["floor-1.png"])
  })

  // BUG: apps/customer/components/order/order-context.tsx:175 treats "no error" as "deleted", but RLS silently deletes 0 rows once the
  // order is paid (and the storage delete is refused), so a stale tab drops the plan from the screen while the order still has it.
  // Suggested fix: `.delete().eq("id", f.id).select("id")` and only report success when a row came back.
  test.fixme("the order was paid in another tab: removing a plan is refused and the page still shows it", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png"])
    await setOrderStatus(order.id, "paid")
    await wizard.removePlan("floor-1.png")
    await page.waitForTimeout(1000)
    expect(await planRows(db, order.id)).toHaveLength(1) // the database keeps it ...
    await expect(page.getByText("Upload Successful")).toHaveCount(1) // ... so the page must not claim otherwise
  })
})

test.describe("floor plans: typed compass directions", () => {
  const EDGES = [
    { typed: "0", shown: "0° N" },
    { typed: "360", shown: "360° N" },
    { typed: "45", shown: "45° NE" },
  ]
  for (const { typed, shown } of EDGES) {
    test(`${typed} degrees is accepted and shown as ${shown}`, async ({ factory, openAs }) => {
      const { page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png"])
      await wizard.typeCompass("Entrance", typed)
      await wizard.saveCompass()
      await expect(page.getByText(shown)).toBeVisible()
    })
  }

  test("a heading above 360 cannot be typed, a minus sign and letters are ignored", async ({ factory, openAs }) => {
    const { wizard } = await onFloorPlanStep({ factory, openAs }, ["png"])
    await wizard.typeCompass("Entrance", "3617")
    await expect(wizard.degreesInput("Entrance")).toHaveValue("36")
    await wizard.degreesInput("Entrance").fill("")
    await wizard.degreesInput("Entrance").pressSequentially("-1e5abc")
    await expect(wizard.degreesInput("Entrance")).toHaveValue("15")
  })

  test("Save directions stays off until something is typed", async ({ factory, openAs }) => {
    const { page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png"])
    await page.getByRole("button", { name: "Enter Manually" }).click()
    await expect(page.getByRole("button", { name: "Save directions" })).toBeDisabled()
    await wizard.degreesInput("Center").pressSequentially("9")
    await expect(page.getByRole("button", { name: "Save directions" })).toBeEnabled()
  })

  test("a saved direction can be removed again before payment", async ({ factory, openAs, db }) => {
    const { order, page, wizard } = await onFloorPlanStep({ factory, openAs }, ["png"])
    await wizard.typeCompass("Center", "200")
    await wizard.saveCompass()
    await expect(page.getByText("200° SSW")).toBeVisible()
    await wizard.removeCompass("Center").click()
    await expect(page.getByText("200° SSW")).toHaveCount(0)
    expect((await db.from("orders").select("compass_center_deg").eq("id", order.id).single()).data?.compass_center_deg).toBeNull()
  })
})
