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

/** Shown only when the server runs with stubbed services (development / staging). */
export function DevOtpNotice({ code, env }: { code?: string; env?: string }) {
  if (!code) return null
  return (
    <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs text-amber-800">
      {env === "staging" ? "Staging" : "Development"} mode: no Call is sent. Any number works, use code{" "}
      <strong className="font-semibold">{code}</strong>.
    </p>
  )
}
