import "server-only"
import { createClient } from "@supabase/supabase-js"
import type { Database } from "@repo/db/types"
import { SUPABASE_URL } from "./env"

/**
 * Service-role client. BYPASSES RLS. Use only inside server actions / route handlers,
 * only after the caller has been authenticated and authorised, and only for operations
 * customers must not perform themselves (payment capture, signed report access, ...).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Error("Missing environment variable SUPABASE_SECRET_KEY")
  return createClient<Database>(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
