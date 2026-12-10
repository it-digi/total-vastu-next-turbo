"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Clock, Star } from "lucide-react"
import { PaymentPanel } from "../payments/payment-panel"
import type { Consultant } from "../../lib/data"
import { fmtDate, fmtTime } from "../../lib/booking"
import type { BookingView } from "../../lib/queries/bookings"
import { ConsultantAvatar } from "./avatar"

function useCountdown(until: string | null) {
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    if (!until) return
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(until).getTime() - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [until])
  return left
}

export function AppointmentReview({ consultant, booking }: { consultant: Consultant; booking: BookingView }) {
  const router = useRouter()
  const left = useCountdown(booking.hold_expires_at)
  const expired = left === 0
  const start = new Date(booking.starts_at)
  const end = new Date(booking.ends_at)
  const mm = left === null ? "--" : String(Math.floor(left / 60)).padStart(2, "0")
  const ss = left === null ? "--" : String(left % 60).padStart(2, "0")

  return (
    <div className="mx-auto w-full max-w-[640px] rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-8">
      <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.7px] text-slate-900">
        Review Appointment details
      </h1>
      <p className="mt-1.5 text-sm text-slate-500">Please confirm your information before payment.</p>

      <div className="mt-5 flex flex-col gap-4 rounded-xl border border-[#ebe5df] bg-[#faf8f5] p-4 sm:flex-row sm:items-stretch">
        <div className="flex flex-1 items-center gap-4">
          <div className="relative shrink-0">
            <ConsultantAvatar consultant={consultant} className="size-16 rounded-full border-[3px] border-amber-400" />
            <span className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full border-2 border-white bg-emerald-500" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-medium text-slate-900">{consultant.name}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              <Star className="size-3 fill-amber-500 text-amber-500" aria-hidden />
              <span className="font-semibold text-slate-900">{consultant.rating}</span> ({consultant.reviews} reviews)
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
              {consultant.categories.includes("Residential") && (
                <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-orange-700">Residential</span>
              )}
              {consultant.categories.includes("Commercial") && (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-blue-700">Commercial</span>
              )}
            </div>
          </div>
        </div>
        {booking.property && (
          <>
            <span className="hidden w-px bg-orange-200/70 sm:block" aria-hidden />
            <div className="flex flex-1 items-center gap-3">
              <img alt="" src={booking.property.image} className="size-[92px] shrink-0 rounded-lg object-cover" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{booking.property.title}</p>
                <p className="mt-1 text-xs text-slate-600">{booking.property.location}</p>
                <span className="mt-2 inline-block rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">
                  {booking.property.type === "industrial" ? "Industrial" : "Residential"}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 rounded-xl border border-orange-100 bg-[#fffaf3] p-4 text-sm">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date</dt>
          <dd className="mt-1 font-medium text-slate-900">{fmtDate(start)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Time (IST)</dt>
          <dd className="mt-1 font-medium text-slate-900">
            {fmtTime(start)} – {fmtTime(end)}
          </dd>
        </div>
      </dl>

      <p
        className={`mt-3 flex items-center gap-2 text-xs ${expired ? "text-red-600" : "text-slate-500"}`}
        role={expired ? "alert" : undefined}
      >
        <Clock className="size-3.5" aria-hidden />
        {expired ? (
          <>
            Your slot hold expired.{" "}
            <Link href={`/consultants/${consultant.id}/schedule`} className="font-medium underline">
              Choose a time again
            </Link>
          </>
        ) : (
          <>
            Slot held for you for {mm}:{ss}.{" "}
            <Link href={`/consultants/${consultant.id}/schedule`} className="font-medium text-orange-600">
              Change time
            </Link>
          </>
        )}
      </p>

      <div className="mt-5">
        <PaymentPanel
          purpose="consultation"
          refId={booking.id}
          priceLabel="Session Fee"
          disabled={expired}
          onPaid={() => router.push(`/consultants/${consultant.id}/confirmed?booking=${booking.id}`)}
        />
      </div>
    </div>
  )
}
