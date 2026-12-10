import { expect, test } from "../../fixtures"
import { GeneratorAuthPage } from "../../pages/generator-auth.page"
import { URLS } from "../../support/env"
import { unique } from "../../support/factories"
import { rolesOf } from "../../support/generator-edge"

test.describe("generator sign-in: rejected credentials", () => {
  test("a wrong password shows one alert and stays on the sign-in screen", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.signIn(generator.email, "definitely-not-it")
    await expect(signIn.alert).toHaveText("Wrong email or password.")
    await expect(page).toHaveURL(/\/sign-in/)
    await expect(signIn.submit).toBeEnabled() // not stuck on "Signing in…"
  })

  test("an unknown email gets the same message as a wrong password (no account probing)", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.signIn(generator.email, "wrong")
    const known = await signIn.alert.textContent()
    await signIn.signIn(`nobody-${unique("x").replace(/\s/g, "")}@e2e.test`, generator.password)
    await expect(signIn.alert).toHaveText(known!)
  })

  test("a password with a different case is rejected", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.signIn(generator.email, generator.password.toUpperCase())
    await expect(signIn.wrongCredentialsMessage).toBeVisible()
  })

  test("a whitespace-only password is sent and rejected, not treated as empty", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.signIn(generator.email, "   ")
    await expect(signIn.wrongCredentialsMessage).toBeVisible()
  })

  test("a password with surrounding spaces is not trimmed", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.signIn(generator.email, ` ${generator.password} `)
    await expect(signIn.wrongCredentialsMessage).toBeVisible()
  })

  test("a whitespace-only email counts as empty: Sign in stays disabled and nothing is sent", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.fill("   ", "some-password")
    await expect(signIn.submit).toBeDisabled()
    await signIn.password.press("Enter") // the browser's own validation also refuses an empty email
    await expect(signIn.alert).toHaveCount(0)
    await expect(page).toHaveURL(/\/sign-in/)
  })

  test("an email with surrounding spaces still signs in", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.signIn(`  ${generator.email}  `, generator.password)
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
  })
})

test.describe("generator sign-in: the form", () => {
  const INCOMPLETE = [
    ["no email", "", "secret"],
    ["no password", "someone@e2e.test", ""],
    ["nothing at all", "", ""],
  ] as const
  for (const [label, email, password] of INCOMPLETE) {
    test(`Sign in stays disabled with ${label}`, async ({ anonymous }) => {
      const page = await anonymous()
      const signIn = new GeneratorAuthPage(page)
      await signIn.open()
      await signIn.fill(email, password)
      await expect(signIn.submit).toBeDisabled()
    })
  }

  test("the eye button reveals and hides the password without changing it", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.password.fill("s3cret value")
    await expect(signIn.password).toHaveAttribute("type", "password")
    await signIn.showPassword.click()
    await expect(signIn.password).toHaveAttribute("type", "text")
    await expect(signIn.password).toHaveValue("s3cret value")
    await signIn.hidePassword.click()
    await expect(signIn.password).toHaveAttribute("type", "password")
    await expect(signIn.password).toHaveValue("s3cret value")
  })

  test("the eye button does not submit the form", async ({ anonymous }) => {
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.fill("someone@e2e.test", "pw")
    await signIn.showPassword.click()
    await expect(signIn.alert).toHaveCount(0)
  })

  test("Enter in the password field submits", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.fill(generator.email, generator.password)
    await signIn.password.press("Enter")
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
  })

  test("a failed attempt can be corrected without reloading", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open()
    await signIn.signIn(generator.email, "nope")
    await expect(signIn.alert).toBeVisible()
    await signIn.signIn(generator.email, generator.password)
    await expect(page).not.toHaveURL(/sign-in/)
    await expect(signIn.alert).toHaveCount(0)
  })
})

test.describe("generator sign-in: where you land", () => {
  test("?next= takes the generator straight to the task they were sent from", async ({ factory, anonymous }) => {
    const generator = await factory.createGenerator()
    const order = await factory.createOrder({ status: "data_verification", generator })
    const page = await anonymous()
    const signIn = new GeneratorAuthPage(page)
    await signIn.open(`/sign-in?next=${encodeURIComponent(`/tasks/${order.id}`)}`)
    await signIn.signIn(generator.email, generator.password)
    await expect(page).toHaveURL(new RegExp(`/tasks/${order.id}$`))
  })

  const UNSAFE = ["//evil.example/steal", "/\\evil.example", "https://evil.example/", "javascript:alert(1)", "/sign-in?next=/sign-in"]
  for (const next of UNSAFE) {
    test(`an unsafe next (${next}) falls back to the queue`, async ({ factory, anonymous }) => {
      const generator = await factory.createGenerator()
      const page = await anonymous()
      const signIn = new GeneratorAuthPage(page)
      await signIn.open(`/sign-in?next=${encodeURIComponent(next)}`)
      await signIn.signIn(generator.email, generator.password)
      await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
      expect(new URL(page.url()).origin).toBe(URLS.generator)
      expect(new URL(page.url()).pathname).toBe("/")
    })
  }

  test("someone already signed in who opens /sign-in is sent on to the queue (or their next)", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createGenerator())
    await page.goto(`${URLS.generator}/sign-in`)
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
    const order = await factory.createOrder()
    await page.goto(`${URLS.generator}/sign-in?next=${encodeURIComponent(`/tasks/${order.id}`)}`)
    await expect(page).toHaveURL(new RegExp(`/tasks/${order.id}`)) // an unassigned order: 404, but the redirect honoured next
  })
})

test.describe("generator sign-in: roles", () => {
  for (const role of ["admin", "consultant"] as const) {
    test(`${role === "admin" ? "an" : "a"} ${role} who signs in with the right password is told there is no generator account`, async ({ factory, anonymous }) => {
      const user = await factory.createUser({ roles: [role] })
      const page = await anonymous()
      const signIn = new GeneratorAuthPage(page)
      await signIn.open()
      await signIn.signIn(user.email, user.password)
      await expect(page).toHaveURL(/no-access/)
      await expect(page.getByRole("heading", { name: "No report generator account" })).toBeVisible()
    })
  }

  test("a generator whose role is revoked mid-session is sent to /no-access on the next page", async ({ factory, openAs, db }) => {
    const generator = await factory.createGenerator()
    const page = await openAs(generator)
    await page.goto(URLS.generator)
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
    await db.from("user_roles").delete().eq("user_id", generator.id).eq("role", "report_generator")
    expect(await rolesOf(generator.id)).toEqual(["customer"])
    await page.goto(URLS.generator)
    await expect(page).toHaveURL(/no-access/)
  })

  test("a customer on /no-access who gets the role is bounced home", async ({ factory, openAs, db }) => {
    const user = await factory.createUser()
    const page = await openAs(user)
    await page.goto(`${URLS.generator}/no-access`)
    await expect(page.getByRole("heading", { name: "No report generator account" })).toBeVisible()
    await db.from("user_roles").insert({ user_id: user.id, role: "report_generator" })
    await page.goto(`${URLS.generator}/no-access`)
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible()
  })

  test("signing out from /no-access returns to sign-in and the session is gone", async ({ factory, openAs }) => {
    const page = await openAs(await factory.createUser())
    await page.goto(`${URLS.generator}/no-access`)
    await page.getByRole("button", { name: "Sign out" }).click()
    await expect(page).toHaveURL(/sign-in/)
    await page.goto(URLS.generator)
    await expect(page).toHaveURL(/sign-in/)
  })
})

test.describe("generator app: signed out", () => {
  const PATHS = [
    ["the queue", () => "/"],
    ["a task", () => "/tasks/00000000-0000-4000-8000-000000000000"],
    ["a task with a trailing segment", () => "/tasks/00000000-0000-4000-8000-000000000000/anything"],
    ["a query string", () => "/?error=x"],
    ["the no-access page", () => "/no-access"],
  ] as const
  for (const [label, path] of PATHS) {
    test(`${label} redirects to sign-in and remembers where you were`, async ({ anonymous }) => {
      const page = await anonymous()
      const target = path()
      await page.goto(`${URLS.generator}${target}`)
      await expect(page).toHaveURL(/\/sign-in/)
      expect(new URL(page.url()).searchParams.get("next")).toBe(target)
    })
  }

  test("the AI proxy routes redirect instead of answering", async ({ request }) => {
    for (const route of ["/api/centroid", "/api/remedies"]) {
      expect((await request.post(`${URLS.generator}${route}`, { data: {}, maxRedirects: 0 })).status(), route).toBe(307)
    }
  })

  test("a garbage session cookie is treated as signed out", async ({ anonymous }) => {
    const page = await anonymous()
    await page.context().addCookies([{ name: "sb-127-auth-token", value: "base64-bm90LWEtc2Vzc2lvbg", domain: "localhost", path: "/" }])
    await page.goto(URLS.generator)
    await expect(page).toHaveURL(/sign-in/)
  })
})
