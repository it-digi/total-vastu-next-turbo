/* eslint-disable no-empty-pattern -- Playwright requires a destructured first argument, even when a fixture has no dependencies */
import { test as base, expect, type BrowserContext, type Page } from "@playwright/test"
import { ai, type Ai } from "../support/ai"
import * as factory from "../support/factories"
import { admin } from "../support/supabase"

type Fixtures = {
  /** service-role client: arrange and verify data (never used to perform the action under test) */
  db: typeof admin
  /** steer the mocked AI services; reset around every test */
  ai: Ai
  /** create users and orders for this test */
  factory: typeof factory
  /** a page already signed in as `user` (session set by API, see sessionCookies) */
  openAs: (user: factory.TestUser) => Promise<Page>
  /** a page with no session */
  anonymous: () => Promise<Page>
}

export const test = base.extend<Fixtures>({
  db: async ({}, use) => use(admin),
  factory: async ({}, use) => use(factory),
  ai: [
    async ({}, use) => {
      await ai.reset()
      await use(ai)
      await ai.reset()
    },
    { auto: true },
  ],
  openAs: async ({ browser }, use) => {
    const contexts: BrowserContext[] = []
    await use(async (user) => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      contexts.push(ctx)
      await ctx.addCookies(await factory.sessionCookies(user))
      return ctx.newPage()
    })
    await Promise.all(contexts.map((c) => c.close()))
  },
  anonymous: async ({ browser }, use) => {
    const contexts: BrowserContext[] = []
    await use(async () => {
      const ctx = await browser.newContext()
      contexts.push(ctx)
      return ctx.newPage()
    })
    await Promise.all(contexts.map((c) => c.close()))
  },
})

export { expect }
