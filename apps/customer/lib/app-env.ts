import "server-only"

/**
 * Which environment the app runs in. Set `APP_ENV` explicitly on every deployment.
 *
 *  - development: local machine, local Supabase (`supabase start`), external services stubbed.
 *  - staging:     deployed server, hosted Supabase (its own project), external services stubbed
 *                 exactly like development, so QA can run the whole flow without real SMS/payments.
 *  - production:  real Supabase Auth OTP, real payment gateway, real SMS. Nothing is stubbed.
 *
 * Fail-safe defaults: an unset/unknown APP_ENV is `production` on a production build (NODE_ENV) and
 * `development` otherwise. An explicit APP_ENV always wins, so a production build (`next build` / `next start`)
 * with APP_ENV=development keeps the stubs: never set it on a public server.
 */
export type AppEnv = "development" | "staging" | "production"

function resolve(): AppEnv {
  const v = process.env.APP_ENV
  if (v === "development" || v === "staging" || v === "production") return v
  return process.env.NODE_ENV === "production" ? "production" : "development"
}

export const APP_ENV: AppEnv = resolve()

/** External services (OTP SMS, payment gateway, SMS notifications) are replaced by local stand-ins. */
export const stubServices = APP_ENV !== "production"

/**
 * Fixed OTP accepted for every phone number when services are stubbed. Development defaults to
 * 123456. Staging is a public server, so it has NO default: set DEV_OTP or the dev login stays off.
 */
export const DEV_OTP: string | undefined = !stubServices
  ? undefined
  : process.env.DEV_OTP || (APP_ENV === "development" ? "123456" : undefined)

/** Anyone-with-the-code login (no SMS) is active. */
export const devLoginEnabled = stubServices && Boolean(DEV_OTP)
