import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./lib/supabase/env"
import { safeNext, signInUrl } from "./lib/auth/redirect"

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

  // Validates the session with Supabase Auth and refreshes the session cookie when needed.
  const { data } = await supabase.auth.getUser()
  const signedIn = Boolean(data.user)
  const { pathname, search } = request.nextUrl
  const onSignIn = pathname.startsWith("/sign-in")

  // Every page except sign-in needs a session. Role checks (report generator) arrive with the task assignment work.
  if (!signedIn && !onSignIn) {
    const redirect = NextResponse.redirect(new URL(signInUrl(pathname + search), request.url))
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  if (signedIn && onSignIn) {
    const redirect = NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url))
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
}
