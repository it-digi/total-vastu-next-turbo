import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./lib/supabase/env"
import { safeNext, signInUrl } from "./lib/auth/redirect"

// Pages that need a signed-in customer. Directory pages (/consultants, /consultants/[slug]) stay public.
const PROTECTED = [/^\/order(\/|$)/, /^\/account(\/|$)/, /^\/reports(\/|$)/, /^\/consultants\/[^/]+\/(schedule|review|confirmed)(\/|$)/]

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  // Validates the JWT signature and refreshes the session cookie when needed.
  const { data } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims?.sub)
  const { pathname, search } = request.nextUrl

  if (!signedIn && PROTECTED.some((re) => re.test(pathname))) {
    const redirect = NextResponse.redirect(new URL(signInUrl(pathname + search), request.url))
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  if (signedIn && pathname.startsWith("/sign-in")) {
    const next = safeNext(request.nextUrl.searchParams.get("next"))
    const redirect = NextResponse.redirect(new URL(next, request.url))
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
}
