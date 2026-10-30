import type { ReactNode } from "react"
import { SiteHeader } from "./site-header"

export function PageShell({
  active,
  footer,
  children,
}: {
  active?: "Reports" | "Consultations"
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-cream-soft">
      <SiteHeader active={active} />
      <main className="mx-auto w-full flex-1 px-4 py-6 lg:py-8">{children}</main>
      {footer ? (
        <footer className="border-t border-[rgba(231,229,228,0.8)] bg-white/60 px-4 py-4 text-center text-xs leading-4 text-slate-400 lg:px-6">
          {footer}
        </footer>
      ) : null}
    </div>
  )
}

export function LegalFooter({ left }: { left: string }) {
  return (
    <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 text-xs text-slate-400 sm:flex-row">
      <span>{left}</span>
      <span className="flex gap-6">
        <a href="#">Privacy Policy</a>
        <a href="#">Terms of Service</a>
        <a href="#">Contact Support</a>
      </span>
    </div>
  )
}
