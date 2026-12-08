import { createClient } from "../supabase/client"
import { signInUrl } from "./redirect"

/** The session ended while a page was open: sign in again, then come back here. */
export async function goToSignIn() {
  // drop what is left of the session, or the proxy would send a half-signed-in visitor straight back
  await createClient().auth.signOut({ scope: "local" })
  window.location.assign(signInUrl(window.location.pathname + window.location.search))
}
