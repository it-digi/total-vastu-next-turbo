import { execFileSync } from "node:child_process"
import path from "node:path"

export const ROOT = path.resolve(__dirname, "../..")

export type Stack = { apiUrl: string; dbUrl: string; publishableKey: string; secretKey: string }

/**
 * Keys of the LOCAL Supabase stack (`supabase start`). Read once by playwright.config.ts and handed to the
 * workers through the environment. Anything that is not localhost is refused: these tests create and delete data.
 */
export function readStack(): Stack {
  if (process.env.E2E_STACK) return JSON.parse(process.env.E2E_STACK) as Stack
  const out = execFileSync("supabase", ["status", "-o", "json"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
  const s = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)) as Record<string, string>
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(s.API_URL ?? "")) throw new Error(`Refusing to run against ${s.API_URL}`)
  const stack = { apiUrl: s.API_URL!, dbUrl: s.DB_URL!, publishableKey: s.PUBLISHABLE_KEY!, secretKey: s.SECRET_KEY! }
  process.env.E2E_STACK = JSON.stringify(stack)
  return stack
}

export const PORTS = { customer: 4001, generator: 4003, consultant: 4004, admin: 4005, ai: 4010 } as const
export const URLS = {
  customer: `http://localhost:${PORTS.customer}`,
  generator: `http://localhost:${PORTS.generator}`,
  consultant: `http://localhost:${PORTS.consultant}`,
  admin: `http://localhost:${PORTS.admin}`,
  ai: `http://127.0.0.1:${PORTS.ai}`,
} as const

/** Dev login: any registered number signs in with this code (APP_ENV=development). */
export const DEV_OTP = "123456"
/** Bearer token the notification worker route is called with. */
export const CRON_SECRET = "e2e-cron-secret"

/** Environment of the apps under test: local stack, dev login, and the AI services pointed at the mock. */
export function appEnv(stack: Stack): Record<string, string> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: stack.apiUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: stack.publishableKey,
    SUPABASE_SECRET_KEY: stack.secretKey,
    APP_ENV: "development",
    DEV_OTP,
    CRON_SECRET,
    COMPASS_API_URL: `${URLS.ai}/compass`,
    CENTROID_API_URL: `${URLS.ai}/centroid`,
    EXTRACT_COORDINATES_API_URL: `${URLS.ai}/extract-coordinates`,
    // Never the real mail service: these override whatever key is in the repo-root .env.
    RESEND_API_URL: `${URLS.ai}/resend`,
    RESEND_API_KEY: "e2e-resend-key",
    CONTACT_FROM_EMAIL: "e2e@totalvastu.test",
    CONTACT_TO_EMAIL: "inbox@totalvastu.test",
    NEXT_DIST_DIR: ".next-e2e",
  }
}
