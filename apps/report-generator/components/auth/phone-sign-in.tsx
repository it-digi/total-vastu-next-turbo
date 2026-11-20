"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { UIButton } from "@repo/ui/ui-button"
import { requestOtp } from "../../app/actions/auth"
import { toE164 } from "../../lib/auth/phone"
import { safeNext } from "../../lib/auth/redirect"
import { DevOtpNotice, PhoneEmblem, PrivacyNotice, PRIMARY_ACTION } from "./auth-parts"

export function PhoneSignIn({ devOtp, env }: { devOtp?: string; env?: string }) {
  const router = useRouter()
  const next = safeNext(useSearchParams().get("next"))
  const [phone, setPhone] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const e164 = toE164(phone)
  const valid = e164 !== null

  async function sendCode(e: React.FormEvent) {
    e.preventDefault()
    if (!e164 || sending) return
    setSending(true)
    setError(null)
    const res = await requestOtp(e164)
    setSending(false)
    if (!res.ok) {
      setError(
        res.error === "rate_limited"
          ? "Too many attempts. Please wait a minute and try again."
          : res.error === "not_registered"
            ? "This number isn't registered for this portal. Ask an admin to add you."
            : "We couldn't send the code. Check the number and try again.",
      )
      return
    }
    router.push(`/sign-in/verify?${new URLSearchParams({ phone: e164, next })}`)
  }

  return (
    <>
      <div className="flex flex-col items-center gap-6">
        <PhoneEmblem />
        <div className="flex w-full flex-col gap-2 text-center">
          <h1 className="text-xl font-medium leading-7 text-[#09090b]">Report generator sign in</h1>
          <p className="text-[15px] leading-6 text-[#717889]">
            We&apos;ll send you a verification code to confirm your number
          </p>
        </div>
      </div>

      <DevOtpNotice code={devOtp} env={env} />

      <form
        className="flex flex-col gap-4"
        onSubmit={sendCode}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="phone" className="text-sm font-medium leading-5 text-[#09090b]">
            Phone Number
          </label>
          <div className="flex h-12 overflow-hidden rounded-[9px] border border-[#e2e2e4] bg-[#f4f4f6] focus-within:border-[#262331]">
            <button
              type="button"
              className="flex h-full items-center gap-[9px] bg-white px-[11px] text-xs leading-[18px]"
              aria-label="Select country code"
            >
              <span className="text-[#09090b]">IND</span>
              <span className="text-[#717889]">+91</span>
              <img alt="" src="/auth/chevron-down.svg" className="size-3.5" />
            </button>
            <span className="w-px bg-[#e2e2e4]" aria-hidden />
            <input
              id="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter phone number"
              className="min-w-0 flex-1 bg-transparent px-3 text-[13px] leading-5 text-[#09090b] outline-none placeholder:text-[#717889]"
            />
          </div>
          <div className="flex flex-col gap-0.5 text-xs leading-4 text-[#717889]">
            <p>Format: 00000-00000</p>
            <p>We&apos;ll send you a verification code to confirm your number</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <UIButton type="submit" disabled={!valid || sending} className={PRIMARY_ACTION}>
          {sending ? "Sending…" : "Send verification code"}
        </UIButton>
      </form>

      <PrivacyNotice />
    </>
  )
}
