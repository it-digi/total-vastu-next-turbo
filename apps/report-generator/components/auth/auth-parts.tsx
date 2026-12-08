export function PrivacyNotice() {
  return (
    <div className="flex min-h-10 items-center gap-1 rounded-[11px] bg-[#ededf1] px-4 py-2.5 text-[11px] leading-[18px] text-[#717889]">
      <span className="text-xs text-black" aria-hidden>
        🔒
      </span>
      <p>Your details are encrypted and used only for authentication</p>
    </div>
  )
}

export const PRIMARY_ACTION =
  "h-10 w-full rounded-[9px] bg-orange-600 text-[13px] font-bold text-white hover:bg-orange-600/90 disabled:opacity-100 disabled:bg-[#828189]"
