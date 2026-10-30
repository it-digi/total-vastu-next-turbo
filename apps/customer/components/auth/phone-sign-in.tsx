"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { UIButton } from "@repo/ui/ui-button"
import { AuthShell, PhoneEmblem, PrivacyNotice, PRIMARY_ACTION } from "./auth-card"

export function PhoneSignIn() {
  const router = useRouter()
  const [phone, setPhone] = useState("")
  const digits = phone.replace(/\D/g, "")
  const valid = digits.length === 10

  return (
    <AuthShell>
      <div className="flex flex-col items-center gap-6">
        <PhoneEmblem />
        <div className="flex w-full flex-col gap-2 text-center">
          <h1 className="text-xl font-medium leading-7 text-[#09090b]">Sign in with your phone</h1>
          <p className="text-[15px] leading-6 text-[#717889]">
            We&apos;ll send you a verification code to confirm your number
          </p>
        </div>
      </div>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) router.push("/sign-in/verify")
        }}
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
            <p>Format: (000) 000-0000</p>
            <p>We&apos;ll send you a verification code to confirm your number</p>
          </div>
        </div>
        <UIButton type="submit" disabled={!valid} className={PRIMARY_ACTION}>
          Send verification code
        </UIButton>
      </form>

      <PrivacyNotice />
    </AuthShell>
  )
}
