import type { ReactNode } from "react"

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream-soft px-4 py-10 font-inter">
      <div className="w-full max-w-[448px] rounded-[14px] border border-[#e2e2e4] bg-white p-6">
        <div className="flex flex-col gap-6">{children}</div>
      </div>
    </main>
  )
}

export function PhoneEmblem() {
  return (
    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-orange-600/10">
      <img alt="" src="/auth/phone.svg" className="size-6" />
    </div>
  )
}

export function PrivacyNotice() {
  return (
    <div className="flex min-h-10 items-center gap-1 rounded-[11px] bg-[#ededf1] px-4 py-2.5 text-[11px] leading-[18px] text-[#717889]">
      <span className="text-xs text-black" aria-hidden>
        🔒
      </span>
      <p>Your phone number is encrypted and used only for authentication</p>
    </div>
  )
}

export const PRIMARY_ACTION =
  "h-10 w-full rounded-[9px] bg-orange-600 text-[13px] font-bold text-white hover:bg-orange-600/90 disabled:opacity-100 disabled:bg-[#828189]"
