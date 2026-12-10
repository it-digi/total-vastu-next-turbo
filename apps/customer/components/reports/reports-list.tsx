"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, Plus } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import type { Report } from "../../lib/data"

const FILTERS = [
  { id: "all", label: "All Reports" },
  { id: "in-progress", label: "In Progress" },
  { id: "completed", label: "Completed" },
] as const

export function ReportsList({ reports }: { reports: Report[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all")
  const items = reports.filter((r) => filter === "all" || r.status === filter)

  return (
    <div className="mx-auto w-full max-w-[1136px]">
      <Link href="/" className="-my-3 inline-flex min-h-11 items-center gap-2 text-sm text-slate-600">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>

      <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div>
          <h1 className="text-4xl font-semibold leading-[44px] tracking-[-0.9px] text-slate-900">My Reports</h1>
          <div className="mt-5 flex gap-2 sm:flex-wrap sm:gap-3" role="tablist" aria-label="Filter reports">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full border px-4 py-2.5 text-sm font-medium sm:px-5 ${
                  filter === f.id
                    ? "border-orange-200 bg-orange-50 text-orange-600"
                    : "border-[#ebe5df] bg-white text-slate-700"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <hr className="border-[#ebe5df] sm:hidden" />
        <UIButton
          asChild
          className="h-[52px] rounded-xl bg-orange-600 px-6 text-base font-semibold text-white hover:bg-orange-600/90 max-sm:w-full"
        >
          <Link href="/order/property-type">
            Generate New Report <Plus className="!size-4" aria-hidden />
          </Link>
        </UIButton>
      </div>

      <ul className="mt-9 flex flex-col gap-4">
        {items.map((r) => {
          const done = r.status === "completed"
          return (
            <li
              key={r.id}
              className="flex flex-col gap-4 rounded-2xl border border-[#ebe5df] bg-white p-4 sm:flex-row sm:items-center sm:p-6"
            >
              <div className="flex flex-1 items-center gap-4">
                <img alt="" src={r.listImage} className="size-[72px] shrink-0 rounded-xl object-cover sm:size-[94px]" />
                <div className="flex-1">
                  <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">{r.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">{r.location}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-600">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${
                        done
                          ? "border-emerald-100 bg-emerald-50 text-emerald-700"
                          : "border-amber-100 bg-amber-50 text-amber-700"
                      }`}
                    >
                      <span className={`size-1.5 rounded-full ${done ? "bg-emerald-500" : "bg-amber-500"}`} />
                      {done ? "Completed" : "In Progress"}
                    </span>
                    <span className="hidden size-1 rounded-full bg-slate-300 sm:block" aria-hidden />
                    {r.note}
                  </div>
                </div>
              </div>
              {!done && (
                <div className="flex gap-2 max-sm:[&>*]:flex-1">
                  {r.canAddCompass && (
                    <UIButton
                      asChild
                      variant="outline"
                      className="h-[42px] rounded-xl border-orange-600 bg-white px-6 font-semibold text-orange-600"
                    >
                      <Link href={`/reports/${r.id}/compass`}>Add Compass</Link>
                    </UIButton>
                  )}
                  {r.canAddLocation && (
                    <UIButton
                      asChild
                      variant="outline"
                      className="h-[42px] rounded-xl border-orange-600 bg-white px-6 font-semibold text-orange-600"
                    >
                      <Link href={`/reports/${r.id}/location`}>Add Location</Link>
                    </UIButton>
                  )}
                  <UIButton
                    asChild
                    variant="outline"
                    className="h-[42px] rounded-xl border-[#2b2b2b] bg-white px-6 font-semibold text-slate-900"
                  >
                    <Link href={`/order/submitted?order=${r.id}`}>Track Status</Link>
                  </UIButton>
                </div>
              )}
              {done && (
                <div className="flex gap-2 max-sm:[&>*]:flex-1">
                  <UIButton
                    asChild
                    variant="outline"
                    className="h-[42px] rounded-xl border-[#2b2b2b] bg-white px-6 font-semibold text-slate-900"
                  >
                    <Link href={`/reports/${r.id}`}>View Report</Link>
                  </UIButton>
                  <UIButton
                    asChild
                    className="h-[42px] rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white shadow-md hover:bg-orange-600/90"
                  >
                    <Link href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu">Book Appointment</Link>
                  </UIButton>
                </div>
              )}
            </li>
          )
        })}
        {items.length === 0 && (
          <li className="rounded-2xl border border-[#ebe5df] bg-white p-8 text-center text-sm text-slate-500">
            No reports here yet.
          </li>
        )}
      </ul>
    </div>
  )
}
