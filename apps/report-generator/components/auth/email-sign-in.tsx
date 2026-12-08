"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Eye, EyeOff } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { signIn } from "../../app/actions/auth"
import { safeNext } from "../../lib/auth/redirect"
import { PrivacyNotice, PRIMARY_ACTION } from "./auth-parts"

const FIELD =
  "h-12 rounded-[9px] border border-[#e2e2e4] bg-[#f4f4f6] px-3 text-[13px] text-[#09090b] outline-none focus:border-[#262331] placeholder:text-[#717889]"

export function EmailSignIn() {
  const router = useRouter()
  const next = safeNext(useSearchParams().get("next"))
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await signIn(email, password)
    if (res.ok) {
      router.replace(next)
      return
    }
    setBusy(false)
    setError(res.error === "rate_limited" ? "Too many attempts. Please wait a minute and try again." : "Wrong email or password.")
  }

  return (
    <>
      <h1 className="text-center text-xl font-medium leading-7 text-[#09090b]">Report generator sign in</h1>

      <form className="flex flex-col gap-4" onSubmit={submit}>
        <label className="flex flex-col gap-1.5 text-sm font-medium leading-5 text-[#09090b]">
          Email
          <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email" className={FIELD} />
        </label>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium leading-5 text-[#09090b]">
            Password
          </label>
          <div className="relative flex flex-col">
            <input id="password" type={visible ? "text" : "password"} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" className={`${FIELD} pr-11`} />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-[#717889] hover:text-[#09090b]"
            >
              {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <UIButton type="submit" disabled={!email || !password || busy} className={PRIMARY_ACTION}>
          {busy ? "Signing in…" : "Sign in"}
        </UIButton>
      </form>

      <PrivacyNotice />
    </>
  )
}
