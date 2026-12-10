import { randomUUID } from "node:crypto"
import { expect, test } from "../../fixtures/edge"
import { AskQuestionPage } from "../../pages/ask-question.page"
import { URLS } from "../../support/env"
import { setOrderStatus } from "../../support/edge"
import { TINY_PNG } from "../../support/files"

const row = (page: import("@playwright/test").Page, name: string) => page.getByRole("listitem").filter({ hasText: name })

test.describe("my reports: every order status", () => {
  const IN_PROGRESS = ["paid", "data_verification", "report_preparation", "in_review"] as const
  for (const status of IN_PROGRESS) {
    test(`a ${status} order is listed as In Progress with Track Status, never as completed`, async ({ factory, openAs }) => {
      const customer = await factory.createUser()
      const generator = await factory.createGenerator()
      const order = await factory.createOrder({ customer, status: status === "paid" ? "paid" : "data_verification", generator })
      if (status === "report_preparation" || status === "in_review") await setOrderStatus(order.id, status)
      const page = await openAs(customer)
      await page.goto(`${URLS.customer}/reports`)
      const item = row(page, order.propertyName)
      await expect(item.getByText("In Progress")).toBeVisible()
      await expect(item.getByRole("link", { name: "Track Status" })).toBeVisible()
      await expect(item.getByRole("link", { name: "View Report" })).toHaveCount(0)
      await expect(item.getByText("Jaipur, Rajasthan")).toBeVisible()
    })
  }

  test("a delivered order is Completed with its report and consultation links, and no Track Status", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer })
    await factory.deliverReport(order, await factory.createGenerator())
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports`)
    const item = row(page, order.propertyName)
    await expect(item.getByText("Completed")).toBeVisible()
    await expect(item).toContainText(/Delivered \d/)
    await expect(item.getByRole("link", { name: "View Report" })).toHaveAttribute("href", `/reports/${order.id}`)
    await expect(item.getByRole("link", { name: "Book Appointment" })).toBeVisible()
    await expect(item.getByRole("link", { name: "Track Status" })).toHaveCount(0)
    await expect(item.getByRole("link", { name: "Add Compass" })).toHaveCount(0)
  })

  for (const status of ["draft", "awaiting_payment", "cancelled", "refunded"]) {
    test(`a ${status} order is not a report and is not listed`, async ({ factory, openAs }) => {
      const customer = await factory.createUser()
      const order = await factory.createOrder({ customer, status: status === "refunded" ? "paid" : "draft" })
      if (status !== "draft") await setOrderStatus(order.id, status)
      const page = await openAs(customer)
      await page.goto(`${URLS.customer}/reports`)
      await expect(page.getByRole("heading", { name: "My Reports" })).toBeVisible()
      await expect(row(page, order.propertyName)).toHaveCount(0)
      await expect(page.getByText("No reports here yet.")).toBeVisible()
    })
  }

  test("a new customer sees the empty message under every filter, and can start a report", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    await page.goto(`${URLS.customer}/reports`)
    for (const tab of ["All Reports", "In Progress", "Completed"]) {
      await page.getByRole("tab", { name: tab }).click()
      await expect(page.getByText("No reports here yet.")).toBeVisible()
    }
    await page.getByRole("link", { name: /Generate New Report/ }).click()
    await expect(page).toHaveURL(/\/order\/property-type/)
  })

  test("only my own orders are listed, never another customer's", async ({ factory, openAs }) => {
    const mine = await factory.createOrder({ propertyName: "Mine Only" })
    const theirs = await factory.createOrder({ propertyName: "Theirs Only" })
    const page = await openAs(mine.customer)
    await page.goto(`${URLS.customer}/reports`)
    await expect(row(page, "Mine Only")).toBeVisible()
    await expect(page.getByText(theirs.propertyName)).toHaveCount(0)
  })

  test("the newest order is listed first", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    await factory.createOrder({ customer, propertyName: "Older Flat" })
    await factory.createOrder({ customer, propertyName: "Newer Flat" })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports`)
    const titles = await page.getByRole("heading", { level: 2 }).allTextContents()
    expect(titles.indexOf("Newer Flat")).toBeLessThan(titles.indexOf("Older Flat"))
  })

  test("Add Compass and Add Location are offered only for what is still missing", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const full = await factory.createOrder({ customer, propertyName: "Complete Data", location: [28.6, 77.2], compass: { entrance: [10, "N"], center: [20, "NNE"], last_wall: [30, "NNE"] } })
    const bare = await factory.createOrder({ customer, propertyName: "Bare Data" })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports`)
    await expect(row(page, full.propertyName).getByRole("link", { name: "Add Compass" })).toHaveCount(0)
    await expect(row(page, full.propertyName).getByRole("link", { name: "Add Location" })).toHaveCount(0)
    await expect(row(page, bare.propertyName).getByRole("link", { name: "Add Compass" })).toBeVisible()
    await expect(row(page, bare.propertyName).getByRole("link", { name: "Add Location" })).toBeVisible()
  })

  test("the list reacts live when an order is delivered while the page is open", async ({ factory, openAs, db }) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer })
    const page = await openAs(customer)
    await page.goto(`${URLS.customer}/reports`)
    await expect(row(page, order.propertyName).getByText("In Progress")).toBeVisible()
    await page.waitForTimeout(2500) // realtime channel subscribes after hydration
    await factory.deliverReport(order, await factory.createGenerator())
    await expect(row(page, order.propertyName).getByText("Completed")).toBeVisible({ timeout: 20_000 })
    expect((await db.from("orders").select("status").eq("id", order.id).single()).data?.status).toBe("delivered")
  })
})

test.describe("a report belongs to its customer", () => {
  const PAGES = ["", "/ask", "/questions", "/compass", "/location", "/invoice"]
  for (const sub of PAGES) {
    test(`another customer opening /reports/<id>${sub} gets a 404`, async ({ factory, openAs }) => {
      const order = await factory.createOrder()
      await factory.deliverReport(order, await factory.createGenerator())
      const stranger = await openAs(await factory.createUser())
      const res = await stranger.goto(`${URLS.customer}/reports/${order.id}${sub}`)
      expect(res?.status()).toBe(404)
      await expect(stranger.getByText(order.propertyName)).toHaveCount(0)
    })
  }

  test("another customer cannot add a compass or a location to an order in progress, even by going to the page", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    const stranger = await openAs(await factory.createUser())
    for (const sub of ["compass", "location"]) expect((await stranger.goto(`${URLS.customer}/reports/${order.id}/${sub}`))?.status()).toBe(404)
  })

  test("an in-progress report that is not yours is a 404 on its status page too", async ({ factory, openAs }) => {
    const order = await factory.createOrder()
    const stranger = await openAs(await factory.createUser())
    expect((await stranger.goto(`${URLS.customer}/order/submitted?order=${order.id}`))?.status()).toBe(404)
  })

  for (const sub of ["", "/ask", "/questions", "/compass", "/location", "/invoice", "/download"]) {
    test(`/reports/<not a uuid>${sub} is a 404`, async ({ factory, openAs }) => {
      const page = await openAs(await factory.createUser())
      expect((await page.goto(`${URLS.customer}/reports/not-a-uuid${sub}`))?.status()).toBe(404)
    })
  }

  test("a well-formed id that matches nothing is a 404", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    expect((await page.goto(`${URLS.customer}/reports/${randomUUID()}`))?.status()).toBe(404)
  })

  test("the PDF comes only to the owner: stranger and anonymous get nothing, the owner gets a PDF", async ({ factory, openAs, anonymous }) => {
    const order = await factory.createOrder()
    await factory.deliverReport(order, await factory.createGenerator())
    const owner = await openAs(order.customer)
    const ok = await owner.request.get(`${URLS.customer}/reports/${order.id}/download`)
    expect(ok.status()).toBe(200)
    expect(ok.headers()["content-type"]).toContain("pdf")
    expect((await ok.body()).subarray(0, 4).toString()).toBe("%PDF")

    const stranger = await openAs(await factory.createUser())
    expect((await stranger.request.get(`${URLS.customer}/reports/${order.id}/download`, { maxRedirects: 0 })).status()).toBe(404)
    const anon = await anonymous()
    const res = await anon.request.get(`${URLS.customer}/reports/${order.id}/download`, { maxRedirects: 0 })
    expect([307, 308, 401, 404]).toContain(res.status())
    expect(res.headers()["location"] ?? "").not.toContain("/storage/")
  })

  test("the report page of a delivered order shows the property, the delivery and the three actions", async ({ factory, openAs }) => {
    const order = await factory.createOrder({ propertyName: "Detail Villa" })
    await factory.deliverReport(order, await factory.createGenerator())
    const page = await openAs(order.customer)
    await page.goto(`${URLS.customer}/reports/${order.id}`)
    await expect(page.getByRole("heading", { name: "Detail Villa" })).toBeVisible()
    await expect(page.getByText("Jaipur, Rajasthan")).toBeVisible()
    await expect(page.getByText("Delivered on")).toBeVisible()
    await expect(page.getByRole("link", { name: /Download Report/ })).toHaveAttribute("href", `/reports/${order.id}/download?dl=1`)
    await expect(page.getByRole("link", { name: /Ask for free/ })).toBeVisible()
    await expect(page.getByRole("link", { name: "Tax invoice" })).toBeVisible()
  })

  test("a delivered report with a missing PDF file answers 404, not a crash", async ({ factory, openAs, db }) => {
    const order = await factory.createOrder()
    await factory.deliverReport(order, await factory.createGenerator())
    await db.from("reports").update({ pdf_path: null }).eq("order_id", order.id)
    const page = await openAs(order.customer)
    expect((await page.request.get(`${URLS.customer}/reports/${order.id}/download`, { maxRedirects: 0 })).status()).toBe(404)
  })
})

test.describe("questions: input and limits", () => {
  const delivered = async ({ factory, openAs }: Pick<Parameters<Parameters<typeof test>[2]>[0], "factory" | "openAs">) => {
    const customer = await factory.createUser()
    const order = await factory.createOrder({ customer })
    const generator = await factory.createGenerator()
    await factory.deliverReport(order, generator)
    const page = await openAs(customer)
    const ask = new AskQuestionPage(page)
    await ask.open(order.id)
    return { customer, order, generator, page, ask }
  }

  test("Send stays off for an empty or whitespace-only question", async ({ factory, openAs }) => {
    const { ask } = await delivered({ factory, openAs })
    await expect(ask.send).toBeDisabled()
    await ask.text.fill("      \n  ")
    await expect(ask.send).toBeDisabled()
    await ask.text.fill("Is the north door fine?")
    await expect(ask.send).toBeEnabled()
  })

  test("a suggested question fills the box and can be edited before sending", async ({ factory, openAs, db }) => {
    const { ask, page, order } = await delivered({ factory, openAs })
    await ask.suggestion(/Agni corner/).click()
    await expect(ask.text).toHaveValue("Is my kitchen placement in Agni corner auspicious?")
    await ask.text.fill("Is my kitchen placement in Agni corner auspicious? It faces south.")
    await ask.send.click()
    await page.waitForURL(/\/questions/)
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    expect((await db.from("questions").select("body").eq("report_id", report!.id)).data).toEqual([{ body: "Is my kitchen placement in Agni corner auspicious? It faces south." }])
  })

  test("the character counter follows the text, up to exactly 500", async ({ factory, openAs }) => {
    const { ask, page } = await delivered({ factory, openAs })
    await ask.text.fill("a".repeat(123))
    await expect(page.getByText("123/500")).toBeVisible()
    await ask.text.fill("b".repeat(500))
    await expect(page.getByText("500/500")).toBeVisible()
  })

  test("a question with markup and line breaks is stored and shown as plain text", async ({ factory, openAs }) => {
    const { ask, page } = await delivered({ factory, openAs })
    let dialogs = 0
    page.on("dialog", (d) => { dialogs++; void d.dismiss() })
    await ask.text.fill("<script>alert(1)</script>\nsecond line <b>bold?</b>")
    await ask.send.click()
    await page.waitForURL(/\/questions/)
    await expect(page.getByText("<script>alert(1)</script>")).toBeVisible()
    await expect(page.getByText("<b>bold?</b>")).toBeVisible()
    expect(dialogs).toBe(0)
  })

  test("an attachment that is not a PDF or image is refused and the question is not sent", async ({ factory, openAs, db, }) => {
    const { ask, page, order } = await delivered({ factory, openAs })
    await ask.text.fill("See my attachment please")
    await ask.attach.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") })
    await ask.send.click()
    await expect(ask.alert.getByText("Attach a PDF, JPG or PNG up to 5 MB.")).toBeVisible()
    await expect(page).toHaveURL(/\/ask/)
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    expect((await db.from("questions").select("id").eq("report_id", report!.id)).data).toEqual([])
  })

  test("an attachment over 5 MB is refused", async ({ factory, openAs }) => {
    const { ask, page } = await delivered({ factory, openAs })
    await ask.text.fill("A big attachment")
    await ask.attach.setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 1) })
    await ask.send.click()
    await expect(ask.alert.getByText("Attach a PDF, JPG or PNG up to 5 MB.")).toBeVisible()
    await expect(page).toHaveURL(/\/ask/)
  })

  test("a small image attachment is sent with the question and linked from it", async ({ factory, openAs, db }) => {
    const { ask, page, order } = await delivered({ factory, openAs })
    await ask.text.fill("Please look at this photo")
    await ask.attach.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: TINY_PNG })
    await ask.send.click()
    await page.waitForURL(/\/questions/)
    await expect(page.getByRole("link", { name: "View attachment" })).toBeVisible()
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    expect((await db.from("questions").select("attachment_path").eq("report_id", report!.id).single()).data?.attachment_path).toMatch(/\.png$/)
  })

  test("a double click on Send asks only one question", async ({ factory, openAs, db }) => {
    const { ask, page, order } = await delivered({ factory, openAs })
    await ask.text.fill("Only once please")
    await ask.send.dblclick()
    await page.waitForURL(/\/questions/)
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    expect((await db.from("questions").select("id").eq("report_id", report!.id)).data).toHaveLength(1)
  })

  test("a second tab that still shows the form gets the limit message instead of a second question", async ({ factory, openAs, db }) => {
    const { ask, page, order, customer } = await delivered({ factory, openAs })
    const other = await openAs(customer)
    const second = new AskQuestionPage(other)
    await second.open(order.id)
    await ask.text.fill("First asker")
    await ask.send.click()
    await page.waitForURL(/\/questions/)
    await second.text.fill("Second asker")
    await second.send.click()
    await other.waitForURL(/\/questions/)
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    expect((await db.from("questions").select("body").eq("report_id", report!.id)).data).toEqual([{ body: "First asker" }])
  })

  test("another customer cannot ask on this report through the database either", async ({ factory, openAs, db }) => {
    const { order } = await delivered({ factory, openAs })
    const stranger = await factory.createUser()
    const { anonClient } = await import("../../support/supabase")
    const api = anonClient()
    await api.auth.signInWithPassword({ email: stranger.email, password: stranger.password })
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    const { error } = await api.from("questions").insert({ report_id: report!.id, body: "I am not the owner" })
    expect(error).not.toBeNull()
    expect((await db.from("questions").select("id").eq("report_id", report!.id)).data).toEqual([])
  })

  test("an in-progress report has no questions page and no ask page", async ({ factory, openAs }) => {
    const customer = await factory.createUser()
    const busy = await factory.createOrder({ customer })
    const page = await openAs(customer)
    expect((await page.goto(`${URLS.customer}/reports/${busy.id}/questions`))?.status()).toBe(404)
    expect((await page.goto(`${URLS.customer}/reports/${busy.id}/ask`))?.status()).toBe(404)
  })

  test("several team replies show in order, each marked as a team response", async ({ factory, openAs, db }) => {
    const { ask, page, order, generator } = await delivered({ factory, openAs })
    await ask.text.fill("Will you reply twice?")
    await ask.send.click()
    await page.waitForURL(/\/questions/)
    const { data: report } = await db.from("reports").select("id").eq("order_id", order.id).single()
    const { data: q } = await db.from("questions").select("id").eq("report_id", report!.id).single()
    await db.from("question_replies").insert({ question_id: q!.id, author_id: generator.id, body: "First reply" })
    await db.from("question_replies").insert({ question_id: q!.id, author_id: generator.id, body: "Second reply" })
    await page.reload()
    await expect(page.getByText("Team Response")).toHaveCount(2)
    const text = await page.locator("main").innerText()
    expect(text.indexOf("First reply")).toBeLessThan(text.indexOf("Second reply"))
    await expect(page.getByText(/reviewing your question/)).toHaveCount(0)
  })
})
