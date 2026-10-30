"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Star } from "lucide-react"
import { PaymentPanel } from "../payments/payment-panel"
import { useOrderOptional } from "../order/order-context"
import type { Consultant } from "../../lib/data"
import { ConsultantAvatar } from "./avatar"

export function AppointmentReview({ consultant }: { consultant: Consultant }) {
  const router = useRouter()
  const params = useSearchParams()
  const order = useOrderOptional()
  const title = order?.propertyName || "3 BHK Apartment"
  const type = order?.propertyType === "industrial" ? "Industrial" : "Residential"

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
        <span className="hidden w-px bg-orange-200/70 sm:block" aria-hidden />
        <div className="flex flex-1 items-center gap-3">
          <img alt="" src="/photos/apartment.jpg" className="size-[92px] shrink-0 rounded-lg object-cover" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{title}</p>
            <p className="mt-1 text-xs text-slate-600">{order?.city ?? "Mohali"}</p>
            <span className="mt-2 inline-block rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">
              {type}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <PaymentPanel
          price={consultant.fee}
          priceLabel="Session Fee"
          onPay={() =>
            router.push(
              `/consultants/${consultant.id}/confirmed?${new URLSearchParams({
                date: params.get("date") ?? "",
                slot: params.get("slot") ?? "",
              }).toString()}`,
            )
          }
        />
      </div>
    </div>
  )
}
