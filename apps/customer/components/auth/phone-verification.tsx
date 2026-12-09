"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { UIButton } from "@repo/ui/ui-button"
import { requestOtp, verifyOtp } from "../../app/actions/auth"
import { maskPhone, toE164 } from "../../lib/auth/phone"
import { safeNext } from "../../lib/auth/redirect"
import { DevOtpNotice, PhoneEmblem, PrivacyNotice, PRIMARY_ACTION } from "./auth-parts"

const LENGTH = 6
const COOLDOWN_SECONDS = 28

function formatCooldown(total: number) {
  const m = String(Math.floor(total / 60)).padStart(2, "0")
  const s = String(total % 60).padStart(2, "0")
  return `${m}:${s}`
}

export function PhoneVerification({ devOtp, env }: { devOtp?: string; env?: string }) {
  const router = useRouter()
  const params = useSearchParams()
  const phone = toE164(params.get("phone") ?? "")
  const next = safeNext(params.get("next"))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(""))
  const [cooldown, setCooldown] = useState(COOLDOWN_SECONDS)
  const refs = useRef<Array<HTMLInputElement | null>>([])
  const complete = digits.every(Boolean)

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  useEffect(() => {
    if (!phone) router.replace("/sign-in")
  }, [phone, router])

  async function verify(e: React.FormEvent) {
    e.preventDefault()
    if (!complete || !phone || busy) return
    setBusy(true)
    setError(null)
    const res = await verifyOtp(phone, digits.join(""))
    if (!res.ok) {
      setBusy(false)
      setDigits(Array(LENGTH).fill(""))
      refs.current[0]?.focus()
      setError("That code is incorrect or has expired. Please try again.")
      return
    }
    router.replace(next)
    router.refresh()
  }

  async function resend() {
    if (!phone || cooldown > 0) return
    setError(null)
    const res = await requestOtp(phone)
    if (!res.ok) {
      setError("We couldn't resend the code. Please try again shortly.")
      return
    }
    setCooldown(COOLDOWN_SECONDS)
  }

  function update(index: number, value: string) {
    const clean = value.replace(/\D/g, "")
    if (!clean) return
    setDigits((prev) => {
      const next = [...prev]
      clean
        .slice(0, LENGTH - index)
        .split("")
        .forEach((d, i) => {
          next[index + i] = d
        })
      return next
    })
    refs.current[Math.min(index + clean.length, LENGTH - 1)]?.focus()
  }

  function onKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Backspace") return
    e.preventDefault()
    setDigits((prev) => {
      const next = [...prev]
      if (next[index]) next[index] = ""
      else if (index > 0) next[index - 1] = ""
      return next
    })
    if (!digits[index] && index > 0) refs.current[index - 1]?.focus()
  }

  return (
    <>
      <div className="flex flex-col items-center gap-6">
        <PhoneEmblem />
        <div className="flex w-full flex-col gap-2 text-center">
          <h1 className="text-xl font-medium leading-7 text-[#09090b]">Verify your phone number</h1>
          <p className="text-[15px] leading-6 text-[#717889]">
            Enter the 6-digit code sent by Call to
          </p>
          <div className="flex items-center justify-center gap-3 font-medium leading-5">
            <span className="text-sm text-[#09090b]">{phone ? maskPhone(phone) : ""}</span>
            <Link href={`/sign-in?${new URLSearchParams({ next })}`} className="text-[13px] text-orange-600">
              Edit phone number
            </Link>
          </div>
        </div>
      </div>

      <DevOtpNotice code={devOtp} env={env} />

      <form
        className="flex flex-col gap-4"
        onSubmit={verify}
      >
        <div className="flex flex-col gap-2.5">
          <label htmlFor="code-0" className="text-sm font-medium leading-5 text-[#09090b]">
            Verification code
          </label>
          <div className="flex gap-2.5">
            {digits.map((digit, i) => (
              <input
                key={i}
                id={`code-${i}`}
                ref={(el) => {
                  refs.current[i] = el
                }}
                type="text"
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${i + 1}`}
                value={digit}
                onChange={(e) => update(i, e.target.value)}
                onKeyDown={(e) => onKeyDown(i, e)}
                onFocus={(e) => e.target.select()}
                className="h-12 min-w-0 flex-1 rounded-[9px] border border-[#e2e2e4] bg-[#f4f4f6] text-center text-[22px] font-medium leading-7 text-[#09090b] outline-none focus:border-2 focus:border-orange-600 focus:bg-white focus:shadow-[0_0_0_3px_rgba(234,88,12,0.2)] data-[filled=true]:bg-white"
                data-filled={Boolean(digit)}
              />
            ))}
          </div>
          <p className="text-xs leading-[18px] text-[#717889]">
            Enter all 6 digits to continue. Code expires in 5 minutes.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <UIButton type="submit" disabled={!complete || busy} className={PRIMARY_ACTION}>
          {busy ? "Verifying…" : "Verify code"}
        </UIButton>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={cooldown > 0}
              onClick={resend}
              className="text-[13px] font-medium leading-5 text-[#717889] enabled:text-orange-600"
            >
              Resend code
            </button>
            {cooldown > 0 && (
              <div className="flex items-center gap-1.5 text-xs leading-[18px] text-[#717889]">
                <img alt="" src="/auth/clock.svg" className="size-3.5" />
                <span>Available in {formatCooldown(cooldown)}</span>
              </div>
            )}
          </div>
          <p className="text-xs leading-[18px] text-[#717889]">
            Call can take up to 30 seconds to arrive. Check your signal before requesting a new code.
          </p>
        </div>
      </form>

      <PrivacyNotice />
    </>
  )
}
