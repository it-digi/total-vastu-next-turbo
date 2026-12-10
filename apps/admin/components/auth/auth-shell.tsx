import type { ReactNode } from "react"

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-[#fdfcf9] px-4 py-10 font-inter">
      <img alt="Total Vastu" src="/logo.png" className="h-11 w-[140px]" />
      <div className="w-full max-w-[448px] rounded-[14px] border border-[#e2e2e4] bg-white p-6">
        <div className="flex flex-col gap-6">{children}</div>
      </div>
    </main>
  )
}
