import { expect, test } from "../../fixtures"
import { CRON_SECRET, URLS } from "../../support/env"

test.describe("notification worker", () => {
  const call = (request: import("@playwright/test").APIRequestContext, auth?: string) =>
    request.get(`${URLS.customer}/api/cron/notifications`, { headers: auth ? { authorization: auth } : {} })

  test("is closed without the secret and with a wrong one", async ({ request }) => {
    expect((await call(request)).status()).toBe(401)
    expect((await call(request, "Bearer nope")).status()).toBe(401)
    expect((await call(request, CRON_SECRET)).status()).toBe(401) // the scheme is part of the secret
  })

  test("with the secret it runs and reports what it did", async ({ request }) => {
    const res = await call(request, `Bearer ${CRON_SECRET}`)
    expect(res.status()).toBe(200)
    expect(await res.json()).toEqual({ claimed: expect.any(Number), sent: expect.any(Number), failed: expect.any(Number) })
  })
})
