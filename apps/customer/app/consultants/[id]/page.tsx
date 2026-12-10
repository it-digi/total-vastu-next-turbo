import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ArrowRight, Star, Video } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { PageShell } from "../../../components/page-shell"
import { ConsultantAvatar } from "../../../components/consultants/avatar"
import { inr } from "../../../lib/data"
import { getConsultant } from "../../../lib/queries/consultants"

export default async function ConsultantProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const c = await getConsultant(id)
  if (!c) notFound()

  return (
    <PageShell
      active="Consultations"
      footer="© 2026 Total Vastu. All rights reserved. Harmonizing spaces through authentic Vedic science."
    >
      <div className="mx-auto w-full max-w-[736px]">
        <Link href="/consultants" className="-my-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-slate-600">
          <ArrowLeft className="size-4" aria-hidden /> Back
        </Link>

        <section className="mt-5 rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-8">
          <div className="flex flex-col gap-5 border-b border-[#f1ece6] pb-6 sm:flex-row">
            <div className="relative shrink-0">
              <ConsultantAvatar
                consultant={c}
                className="size-32 rounded-full border-4 border-amber-400"
              />
              <span className="absolute bottom-1 right-1 size-[18px] rounded-full border-2 border-white bg-emerald-500" />
            </div>
            <div>
              <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.7px] text-slate-900">{c.name}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                <Star className="size-3.5 fill-amber-500 text-amber-500" aria-hidden />
                <span className="font-semibold text-slate-900">{c.rating}</span> ({c.reviews} reviews)
              </p>
              <div className="mt-3 flex gap-2 text-xs font-medium">
                {c.categories.includes("Residential") && (
                  <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 text-orange-700">Residential</span>
                )}
                {c.categories.includes("Commercial") && (
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-blue-700">Commercial</span>
                )}
                {c.categories.includes("Industrial") && (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-0.5 text-slate-700">Industrial</span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 divide-x divide-[#ebe5df] rounded-2xl bg-[#fff8f1] py-5 text-center">
            <div>
              <p className="text-[26px] font-semibold text-slate-900">{c.yearsExperience}</p>
              <p className="text-xs text-slate-600">Years Experience</p>
            </div>
            <div>
              <p className="text-[26px] font-semibold text-slate-900">{c.consultations}</p>
              <p className="text-xs text-slate-600">Consultations</p>
            </div>
          </div>

          <h2 className="mt-6 text-base font-semibold text-slate-900">About</h2>
          <p className="mt-2 text-[15px] leading-6 text-slate-600">{c.about}</p>

          <h2 className="mt-6 text-base font-semibold text-slate-900">Areas of Expertise</h2>
          <ul className="mt-3 flex flex-wrap gap-2 text-xs text-slate-700">
            {c.expertise.map((e) => (
              <li key={e} className="rounded-full bg-slate-100 px-3.5 py-1.5">
                {e}
              </li>
            ))}
          </ul>

          <div className="mt-6 flex items-end justify-between border-t border-[#f1ece6] pt-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Session fee</p>
              <p className="text-2xl font-semibold text-slate-900">
                {inr(c.fee)} <span className="text-xs font-normal text-slate-500">({c.durationMins} minutes)</span>
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <Video className="size-3.5" aria-hidden /> 1-on-1 Video Call
            </span>
          </div>

          <UIButton
            asChild
            className="mt-5 h-[52px] w-full rounded-xl bg-orange-600 text-base font-semibold text-white shadow-md hover:bg-orange-600/90"
          >
            <Link href={`/consultants/${c.id}/schedule`}>
              Book a Session <ArrowRight className="!size-5" aria-hidden />
            </Link>
          </UIButton>
          <p className="mt-3 text-center text-xs text-slate-400">
            100% Satisfaction Guarantee • Reschedule anytime
          </p>
        </section>
      </div>
    </PageShell>
  )
}
