import { expect, test } from "../../fixtures"
import { SignInPage } from "../../pages/sign-in.page"
import { TINY_PNG } from "../../support/files"
import { URLS } from "../../support/env"

const png = { image: { name: "plan.png", mimeType: "image/png", buffer: TINY_PNG } }

test.describe("report generator: who gets in", () => {
  test("a customer's number is not offered a code", async ({ factory, anonymous }) => {
    const customer = await factory.createUser()
    const page = await anonymous()
    const signIn = new SignInPage(page, URLS.generator)
    await signIn.open()
    await signIn.requestCode(customer.phone)
    await expect(signIn.notRegisteredMessage).toBeVisible()
    await expect(page).not.toHaveURL(/verify/)
  })

  test("a signed-in customer is sent to /no-access, not into the workspace", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    for (const path of ["/", `/tasks/${(await factory.createOrder()).id}`]) {
      await page.goto(`${URLS.generator}${path}`)
      await expect(page, path).toHaveURL(/no-access/)
    }
    await expect(page.getByText("No report generator account")).toBeVisible()
  })

  test.describe("task URLs", () => {
    test("malformed and unknown ids are 404", async ({ factory, openAs }) => {
      const page = await openAs(await factory.createGenerator())
      for (const id of ["not-a-uuid", "00000000-0000-4000-8000-000000000000"]) {
        expect((await page.goto(`${URLS.generator}/tasks/${id}`))?.status(), id).toBe(404)
      }
    })

    test("an order nobody assigned to you is 404, even though it is in the queue", async ({ factory, openAs }) => {
      const order = await factory.createOrder()
      const page = await openAs(await factory.createGenerator())
      expect((await page.goto(`${URLS.generator}/tasks/${order.id}`))?.status()).toBe(404)
    })
  })
})

test.describe("report generator: AI proxy routes spend the AI budget", () => {
  test("a customer session gets 403 and the service is never called", async ({ factory, openAs, ai }) => {
    const page = await openAs(await factory.createUser())
    const centroid = await page.request.post(`${URLS.generator}/api/centroid`, { multipart: png, maxRedirects: 0 })
    const remedies = await page.request.post(`${URLS.generator}/api/remedies`, { data: { facingDirection: "N" }, maxRedirects: 0 })
    expect([centroid.status(), remedies.status()]).toEqual([403, 403])
    expect((await ai.calls()).centroid).toBe(0)
  })

  test("an anonymous caller is redirected to sign-in", async ({ request }) => {
    const res = await request.post(`${URLS.generator}/api/centroid`, { multipart: png, maxRedirects: 0 })
    expect(res.status()).toBe(307)
  })

  test("a generator: 400 for a non-image, 200 for a plan, 502 when the AI is down", async ({ factory, openAs, ai }) => {
    const { request } = await openAs(await factory.createGenerator())
    const text = { image: { name: "n.txt", mimeType: "text/plain", buffer: Buffer.from("x") } }
    expect((await request.post(`${URLS.generator}/api/centroid`, { multipart: text })).status()).toBe(400)

    const ok = await request.post(`${URLS.generator}/api/centroid`, { multipart: png })
    expect(ok.status()).toBe(200)
    expect((await ok.json()).boundary).toHaveLength(5)

    await ai.setCentroid("500")
    expect((await request.post(`${URLS.generator}/api/centroid`, { multipart: png })).status()).toBe(502)
  })
})
