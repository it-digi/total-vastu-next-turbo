import { createBrowserClient } from "@supabase/ssr"
import type { Database } from "@repo/db/types"
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env"

/** Browser client (RLS applies; uses the signed-in user's session). */
export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
}
