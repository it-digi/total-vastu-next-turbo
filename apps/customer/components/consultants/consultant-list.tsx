"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, Star } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { inr, type Consultant } from "../../lib/data"
import { ConsultantAvatar } from "./avatar"

const FILTERS = ["All", "Residential", "Industrial", "Commercial"] as const

export function ConsultantList({ consultants }: { consultants: Consultant[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All")
  const items = consultants.filter((c) => filter === "All" || (c.categories as string[]).includes(filter))

  return (
    <div className="mx-auto w-full max-w-[848px]">
      <Link href="/reports" className="-my-3 inline-flex min-h-11 items-center gap-2 text-sm text-slate-600">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>
      <h1 className="mt-5 text-4xl font-semibold leading-[44px] tracking-[-0.9px] text-slate-900">
        Vastu Consultants
      </h1>
      <p className="mt-2 text-base text-slate-600">
        Connect with experienced Vastu experts for personalized guidance.
      </p>

      <div className="mt-6 flex flex-wrap gap-2.5" role="tablist" aria-label="Filter consultants">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-5 py-2.5 text-sm font-medium ${
              filter === f
                ? "border-orange-600 bg-orange-600 text-white"
                : "border-[#ebe5df] bg-white text-slate-700"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <ul className="mt-8 flex flex-col gap-5">
        {items.map((c) => (
          <li
            key={c.id}
            className="flex flex-col gap-5 rounded-2xl border border-[#ebe5df] bg-white p-6 sm:flex-row sm:items-center"
          >
            <ConsultantAvatar
              consultant={{ ...c, photo: c.listPhoto ?? c.photo }}
              className="size-[110px] shrink-0 rounded-2xl border-2 border-amber-200"
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold text-slate-900">{c.name}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                <Star className="size-3.5 fill-amber-500 text-amber-500" aria-hidden />
                <span className="font-semibold text-slate-900">{c.rating}</span> ({c.reviews} reviews)
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {c.highlights.map((h) => (
                  <span key={h} className="rounded bg-orange-50 px-2.5 py-1 font-medium text-orange-800">
                    {h}
                  </span>
                ))}
                {c.tags.map((t) => (
                  <span key={t} className="rounded bg-slate-100 px-2.5 py-1 text-slate-700">
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col sm:items-end">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Session fee</span>
              <p className="text-xl font-semibold text-slate-900">
                {inr(c.fee)} <span className="text-sm font-normal text-slate-500">/ {c.durationMins} mins</span>
              </p>
              <UIButton
                asChild
                variant="outline"
                className="mt-3 h-[42px] rounded-xl border-orange-600 bg-white px-8 font-semibold text-orange-600 hover:bg-orange-50"
              >
                <Link href={`/consultants/${c.id}`}>View Profile</Link>
              </UIButton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
