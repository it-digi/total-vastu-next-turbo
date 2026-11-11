import "server-only"
import { APP_ENV } from "./app-env"
import { friendlyError, isKnownError } from "./errors"

/**
 * Server logging standard. Every server-side failure that is turned into a user-facing message,
 * a status code or a retry MUST be logged here first, so the user's "something went wrong" always
 * has a matching line in the server output.
 *
 *   log.error("payNow", "capture failed", { paymentId }, err)   // unexpected: needs attention
 *   log.warn(...)                                                // expected business rule (slot_taken)
 *   log.info(...)                                                // notable events
 *   return { error: fail("holdSlot", error) }                    // log + customer-facing copy
 *
 * Output is one JSON line per event when APP_ENV=production (grep/ship friendly) and a readable line
 * in development. NEVER log secrets, OTP codes, tokens or raw phone numbers/PII: pass ids only.
 */
type Level = "error" | "warn" | "info"
type Ctx = Record<string, unknown>

/** Plain-object view of whatever was thrown/returned (Error, PostgrestError, AuthError, string). */
function describe(err: unknown): Ctx | undefined {
  if (err === undefined || err === null) return undefined
  if (typeof err === "string") return { message: err }
  const e = err as { message?: unknown; code?: unknown; status?: unknown; details?: unknown; hint?: unknown }
  return { message: e.message ?? String(err), code: e.code, status: e.status, details: e.details, hint: e.hint }
}

function emit(level: Level, scope: string, message: string, ctx?: Ctx, err?: unknown) {
  const entry = { level, scope, message, ...ctx, ...(err !== undefined && { error: describe(err) }) }
  const print = console[level]
  if (APP_ENV === "production") print(JSON.stringify({ time: new Date().toISOString(), ...entry }))
  else print(`[${scope}] ${message}`, { ...ctx, ...(err !== undefined && { error: describe(err) }) })
}

export const log = {
  error: (scope: string, message: string, ctx?: Ctx, err?: unknown) => emit("error", scope, message, ctx, err),
  warn: (scope: string, message: string, ctx?: Ctx, err?: unknown) => emit("warn", scope, message, ctx, err),
  info: (scope: string, message: string, ctx?: Ctx) => emit("info", scope, message, ctx),
}

/**
 * Log a failed database/RPC call and return the customer-facing message. Errors our SQL functions
 * raise on purpose (see lib/errors.ts) are warnings; anything else is an error.
 */
export function fail(scope: string, err: unknown, fallback?: string): string {
  const message = describe(err)?.message
  const raw = typeof message === "string" ? message : undefined
  const known = isKnownError(raw)
  log[known ? "warn" : "error"](scope, known ? "request rejected" : "request failed", undefined, err)
  return friendlyError(raw, fallback)
}
