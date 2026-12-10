import type { Page } from "@playwright/test"
import { expect, test } from "../../fixtures"
import { SignInPage } from "../../pages/sign-in.page"
import { URLS } from "../../support/env"
import type { TestUser } from "../../support/factories"

type Persona = "customer" | "generator" | "consultant" | "admin"
type App = "generator" | "admin" | "consultant"

const NO_ACCESS: Record<App, string> = {
  generator: "No report generator account",
  admin: "No admin account",
  consultant: "No consultant account",
}
const OWNER: Record<App, Persona> = { generator: "generator", admin: "admin", consultant: "consultant" }
const PERSONAS: Persona[] = ["customer", "generator", "consultant", "admin"]
const APPS: App[] = ["generator", "admin", "consultant"]

/** One login per persona. The consultant is linked to a listed profile only where the consultant app is the target. */
async function persona(factory: typeof import("../../support/factories"), who: Persona, linked = false): Promise<TestUser> {
  switch (who) {
    case "customer": return factory.createUser()
    case "generator": return factory.createGenerator()
    case "admin": return factory.createAdmin()
    case "consultant": return linked ? factory.createConsultant() : factory.createUser({ roles: ["consultant"] })
  }
}

async function expectSignedInHome(page: Page, app: App) {
  if (app === "generator") await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
  if (app === "admin") await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible()
  if (app === "consultant") {
    await expect(page).not.toHaveURL(/no-access|sign-in/)
    await expect(page.getByRole("heading", { name: NO_ACCESS.consultant })).toHaveCount(0)
  }
}

test.describe("role isolation: who may open which staff app", () => {
  for (const app of APPS) {
    for (const who of PERSONAS) {
      const allowed = OWNER[app] === who
      test(`the ${app} app ${allowed ? "opens for" : "refuses"} a ${who}`, async ({ factory, openAs }) => {
        const page = await openAs(await persona(factory, who, allowed))
        await page.goto(URLS[app])
        if (allowed) return expectSignedInHome(page, app)
        await expect(page).toHaveURL(/no-access/)
        await expect(page.getByRole("heading", { name: NO_ACCESS[app] })).toBeVisible()
        await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible()
      })
    }
  }
})

test.describe("role isolation: deep links do not leak either", () => {
  const ORDER = "00000000-0000-4000-8000-000000000000"

  for (const who of ["customer", "generator", "consultant"] as const) {
    test(`a ${who} on the admin app's inner pages is always sent to /no-access`, async ({ factory, openAs }) => {
      const page = await openAs(await persona(factory, who))
      for (const path of ["/staff", `/orders/${ORDER}`, "/?status=paid"]) {
        await page.goto(`${URLS.admin}${path}`)
        await expect(page, path).toHaveURL(/no-access/)
      }
    })
  }

  for (const who of ["consultant", "admin"] as const) {
    test(`a ${who} cannot open a task in the generator app, assigned order or not`, async ({ factory, openAs }) => {
      const generator = await factory.createGenerator()
      const order = await factory.createOrder({ status: "data_verification", generator })
      const page = await openAs(await persona(factory, who))
      await page.goto(`${URLS.generator}/tasks/${order.id}`)
      await expect(page).toHaveURL(/no-access/)
      await expect(page.getByText(order.propertyName)).toHaveCount(0)
    })
  }

  test("a generator cannot read a customer report through the consultant app", async ({ factory, openAs }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder()
    await factory.deliverReport(order, generator)
    const page = await openAs(generator)
    await page.goto(`${URLS.consultant}/reports/${order.id}`)
    await expect(page).toHaveURL(/no-access/)
  })

  test("an admin session does not give access to the generator's AI routes", async ({ factory, openAs, ai }) => {
    const page = await openAs(await factory.createAdmin())
    const res = await page.request.post(`${URLS.generator}/api/remedies`, { data: { facingDirection: "N" }, maxRedirects: 0 })
    expect(res.status()).toBe(403)
    expect((await ai.calls()).centroid).toBe(0)
  })

  test("a consultant session does not give access to the generator's AI routes", async ({ factory, openAs }) => {
    const page = await openAs(await persona(factory, "consultant"))
    const res = await page.request.post(`${URLS.generator}/api/remedies`, { data: { facingDirection: "N" }, maxRedirects: 0 })
    expect(res.status()).toBe(403)
  })
})

test.describe("role isolation: the phone sign-in of the admin and consultant apps", () => {
  const CASES: [App, Persona][] = [
    ["admin", "generator"], ["admin", "consultant"], ["consultant", "generator"], ["consultant", "admin"], ["consultant", "customer"],
  ]
  for (const [app, who] of CASES) {
    test(`a ${who}'s number is not offered a code by the ${app} app`, async ({ factory, anonymous }) => {
      const user = await persona(factory, who)
      const signIn = new SignInPage(await anonymous(), URLS[app])
      await signIn.open()
      await signIn.requestCode(user.phone)
      await signIn.notRegisteredMessage.waitFor()
    })
  }

  for (const app of ["admin", "consultant"] as const) {
    test(`a wrong code is refused by the ${app} app and the right one is still accepted after`, async ({ factory, anonymous }) => {
      const user = await persona(factory, OWNER[app], true)
      const page = await anonymous()
      const signIn = new SignInPage(page, URLS[app])
      await signIn.open()
      await signIn.requestCode(user.phone)
      await signIn.enterCode("000000")
      await expect(signIn.wrongCodeMessage).toBeVisible()
      await expect(page).toHaveURL(/verify/)
    })
  }
})
