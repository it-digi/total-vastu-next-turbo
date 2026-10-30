import Image from "next/image"
import Link from "next/link"
import { UIButton } from "@repo/ui/ui-button"
import { SiteHeader } from "../site-header"

const SECONDARY_BUTTON =
  "h-auto w-full rounded-2xl border-cream-line bg-white px-4 py-3.5 text-sm font-medium text-stone-800 hover:bg-stone-50 lg:h-12 lg:rounded-xl lg:p-3 lg:text-[13.8px] lg:font-normal lg:text-black"

function EnergyBadge({ className }: { className?: string }) {
  return (
    <div
      className={`absolute flex items-center gap-2 bg-white px-3 py-2 lg:gap-3 lg:rounded-2xl lg:border lg:border-white/60 lg:bg-white/90 lg:p-[9px] lg:backdrop-blur-[6px] ${className ?? ""}`}
    >
      <span className="size-2.5 shrink-0 rounded-full bg-emerald-500 lg:size-3" aria-hidden />
      <span className="flex flex-col whitespace-nowrap font-semibold">
        <span className="text-[10px] uppercase leading-[14px] text-stone-400 lg:text-[11px] lg:leading-[16.5px] lg:tracking-[0.55px]">
          Ishanya &amp; Vayu Balanced
        </span>
        <span className="text-[11px] leading-[14px] text-stone-800 lg:text-xs lg:leading-4">
          Positive Energy Score: 98.4%
        </span>
      </span>
    </div>
  )
}

function TrustBadges() {
  return (
    <div className="flex items-center gap-3 lg:gap-2">
      <div className="flex items-center">
        <span className="-mr-2 flex size-8 items-center justify-center rounded-full border-2 border-cream-soft bg-orange-100 lg:border-cream">
          <img alt="" src="/landing/star.svg" className="size-3.5" />
        </span>
        <span className="-mr-2 flex size-8 items-center justify-center rounded-full border-2 border-cream-soft bg-red-100 lg:border-cream">
          <img alt="" src="/landing/sparkles.svg" className="size-3.5" />
        </span>
        <span className="flex size-8 items-center justify-center rounded-full border-2 border-cream-soft bg-amber-100 lg:border-cream">
          <img alt="" src="/landing/check.svg" className="size-3.5" />
        </span>
      </div>
      <p className="flex-1 text-xs font-medium leading-[17px] text-stone-500 lg:leading-4">
        Over 10,000+ certified Vastu audits completed
      </p>
    </div>
  )
}

export function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cream-soft lg:bg-cream">
      <SiteHeader bordered={false} />

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:grid lg:grid-cols-12">
        <section className="flex flex-col gap-4 px-4 pb-6 pt-5 lg:col-span-5 lg:justify-center lg:px-0 lg:py-20 lg:pl-16 lg:pr-8">
          <div className="flex flex-col gap-4 lg:w-[448px] lg:pt-0.5">
            <div className="flex flex-col gap-3 lg:gap-4">
              <h1 className="text-[34px] font-semibold leading-[42px] text-gray-900 lg:text-[43px] lg:leading-[54px] lg:tracking-[-1.08px]">
                Harmonious Spaces{" "}
                <span className="block text-orange-600 lg:inline">Brighter Lives</span>
              </h1>
              <p className="text-base leading-6 text-stone-600 lg:text-lg lg:leading-7">
                Get expert Vastu analysis for your home,<br className="hidden lg:block" /> workplace or industrial space.
              </p>
            </div>

            <div className="relative flex h-[300px] overflow-hidden rounded-[20px] lg:hidden">
              <Image
                src="/landing/hero.png"
                alt="Sunlit Vedic living space annotated with Vastu zones"
                fill
                sizes="393px"
                className="object-cover"
                priority
              />
              <EnergyBadge className="left-3 top-3 rounded-[14px]" />
            </div>

            <div className="flex flex-col gap-4 lg:w-[338px] lg:gap-6 lg:pb-8 lg:pt-4">
              <div className="flex flex-col items-center gap-3 lg:items-start">
                <UIButton
                  asChild
                  className="h-11 w-full rounded-xl bg-orange-600 p-4 text-base font-semibold text-white shadow-[0_6px_7px_rgba(235,89,13,0.25)] hover:bg-orange-600/90 lg:h-12 lg:tracking-[0.4px] lg:shadow-[0_10px_15px_-3px_rgba(25,35,56,0.2),0_4px_6px_-4px_rgba(25,35,56,0.2)]"
                >
                  <Link href="/order/property-type">Get Started</Link>
                </UIButton>
                <p className="text-sm text-stone-500">
                  Already have an account?{" "}
                  <Link href="/sign-in" className="font-semibold text-orange-600 lg:font-medium">
                    Sign in
                  </Link>
                </p>
              </div>

              <div className="flex flex-col gap-3 lg:gap-2">
                <UIButton asChild variant="outline" className={SECONDARY_BUTTON}>
                  <Link href="/sign-in">
                    <img alt="" src="/landing/google.svg" className="size-5 lg:h-[23px] lg:w-[23.294px]" />
                    Log in with Google
                  </Link>
                </UIButton>
                <UIButton asChild variant="outline" className={SECONDARY_BUTTON}>
                  <Link href="/sign-in">
                    <img alt="" src="/landing/phone.svg" className="size-[18px] lg:size-[17px]" />
                    Log in with Phone Number
                  </Link>
                </UIButton>
              </div>
            </div>

            <div className="h-px bg-cream-divider lg:hidden" />
            <TrustBadges />
          </div>
        </section>

        <section className="relative hidden bg-stone-100 lg:col-span-7 lg:block lg:min-h-[769px]">
          <Image
            src="/landing/hero.png"
            alt="Sunlit Vedic living space annotated with Vastu zones"
            fill
            sizes="(min-width: 1440px) 840px, 58vw"
            className="object-cover"
            priority
          />
          <div className="absolute inset-y-0 left-[-55.5px] w-[263px] bg-gradient-to-r from-cream from-[21%] via-[rgba(255,251,245,0.3)] via-[42%] to-[rgba(255,251,245,0)] to-[56%]" />
          <EnergyBadge className="right-2 top-2" />
        </section>
      </main>

      <footer className="border-t border-cream-rule bg-cream-soft p-4 lg:bg-cream lg:px-8 lg:pb-3.5 lg:pt-[18px]">
        <p className="text-center text-[10px] uppercase leading-[15px] text-stone-400 lg:text-[11px] lg:leading-[16.5px] lg:tracking-[1.1px]">
          Total Vastu • Vedic Space Architecture &amp; Energy Harmonization
        </p>
      </footer>
    </div>
  )
}
