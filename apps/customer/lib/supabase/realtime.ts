import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Realtime joins a channel with whatever token the socket has at that moment. The browser client reads the session
 * from cookies asynchronously, so a channel opened straight away joins as anonymous and the server rejects
 * row-level filters ("invalid column for filter user_id"). Attach the signed-in token first.
 */
export async function authorizeRealtime(supabase: SupabaseClient): Promise<void> {
  const { data } = await supabase.auth.getSession()
  if (data.session) await supabase.realtime.setAuth(data.session.access_token)
}
