import { defineConfig, devices } from "@playwright/test"
import { appEnv, PORTS, readStack, ROOT, URLS } from "./support/env"

const env = { ...(process.env as Record<string, string>), ...appEnv(readStack()) }

/** One production-mode server per app. `E2E_SKIP_BUILD=1` reuses the previous build (.next-e2e). */
const app = (name: string, port: number) => ({
  command: `node e2e/support/serve-app.mjs ${name}`,
  cwd: ROOT,
  url: `http://localhost:${port}/sign-in`,
  env: { ...env, PORT: String(port) },
  reuseExistingServer: !process.env.CI,
  timeout: 10 * 60_000,
  stderr: "pipe" as const,
})

export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",
  globalSetup: "./support/global-setup.ts",
  globalTeardown: "./support/global-teardown.ts",
  // The apps share one local database and one AI mock whose mode is global: run tests one at a time.
  // Tests stay independent (each arranges its own data), so this can be relaxed per-suite later.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    viewport: { width: 1440, height: 900 },
    actionTimeout: 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: [
    { command: "node e2e/support/ai-mock-server.mjs", cwd: ROOT, url: `${URLS.ai}/__health`, env: { ...env, PORT: String(PORTS.ai) }, reuseExistingServer: !process.env.CI },
    app("customer", PORTS.customer),
    app("report-generator", PORTS.generator),
    app("consultant", PORTS.consultant),
    app("admin", PORTS.admin),
  ],
})
