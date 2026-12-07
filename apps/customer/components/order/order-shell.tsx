import type { ReactNode } from "react"
import { SiteHeader } from "../site-header"
import { Stepper } from "./stepper"

export function OrderShell({
  current,
  footer = false,
  hideSignIn,
  children,
}: {
  current?: number
  footer?: boolean
  hideSignIn?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-cream-soft">
      <SiteHeader hideSignIn={hideSignIn} />
      <div className="relative flex flex-1 flex-col overflow-hidden">
        <img
          alt=""
          src="/order/mandala.png"
          aria-hidden
          className="pointer-events-none absolute -left-[400px] top-[187px] hidden h-[845px] w-[844px] max-w-none object-cover opacity-5 lg:block"
        />
        <img
          alt=""
          src="/order/mandala.png"
          aria-hidden
          className="pointer-events-none absolute left-[987px] top-[-534px] hidden h-[845px] w-[844px] max-w-none object-cover opacity-5 lg:block"
        />
        {current ? <Stepper current={current} /> : null}
        <main className="relative mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-6 lg:py-8">
          {children}
        </main>
      </div>
      {footer && (
        <footer className="hidden border-t border-[rgba(231,229,228,0.8)] bg-white/60 pb-4 pt-[17px] text-center text-xs leading-4 text-slate-400 lg:block">
          Total Vastu © 2025. Harmonious Spaces, Brighter Lives.
        </footer>
      )}
    </div>
  )
}
