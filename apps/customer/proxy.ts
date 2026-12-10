import { createServerClient } from "@supabase/ssr"
import { isAuthRetryableFetchError } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./lib/supabase/env"
import { safeNext, signInUrl } from "./lib/auth/redirect"

// Pages that need a signed-in customer. Directory pages (/consultants, /consultants/[slug]) stay public.
const PROTECTED = [/^\/order(\/|$)/, /^\/account(\/|$)/, /^\/reports(\/|$)/, /^\/consultants\/[^/]+\/(schedule|review|confirmed)(\/|$)/]

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  let cacheHeaders: Record<string, string> = {}

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        // A response that carries a session cookie must never be cached (it would hand one user's session to another).
        cacheHeaders = headers
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v))
      },
    },
  })

  // Validates the JWT signature and refreshes the session cookie when needed.
  const { data, error } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims?.sub)
  const { pathname, search } = request.nextUrl
  const redirectTo = (url: URL) => {
    const redirect = NextResponse.redirect(url)
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    Object.entries(cacheHeaders).forEach(([k, v]) => redirect.headers.set(k, v))
    return redirect
  }

  const needsSession = PROTECTED.some((re) => re.test(pathname))
  if (!signedIn && isAuthRetryableFetchError(error)) return authUnavailable(response, needsSession)

  // A redirect breaks a server action call (the client expects an action reply). Actions check auth themselves.
  if (request.headers.has("next-action")) return response

  if (!signedIn && needsSession) return redirectTo(new URL(signInUrl(pathname + search), request.url))

  if (signedIn && pathname.startsWith("/sign-in")) {
    return redirectTo(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url))
  }

  return response
}

/**
 * The auth server could not be reached (network, 5xx), so the session is unknown, not gone: the refresh token is still
 * valid. Sending the visitor to sign-in would throw it away; ask them to retry instead.
 */
function authUnavailable(response: NextResponse, needsSession: boolean) {
  if (!needsSession) return response
  return new NextResponse("Service temporarily unavailable. Please retry in a moment.", { status: 503, headers: { "Retry-After": "5", "Cache-Control": "no-store" } })
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
}
