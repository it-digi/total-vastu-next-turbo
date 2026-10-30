"use client"

import { useState } from "react"
import { Lock } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { inr } from "../../lib/data"

const METHODS = [
  { id: "upi", label: "UPI (GPay, PhonePe, etc.)", icon: "/icons/upi.svg", badge: "FASTEST" },
  { id: "card", label: "Credit / Debit Card", icon: "/icons/card.svg" },
  { id: "netbanking", label: "Net Banking", icon: "/icons/netbanking.svg" },
]

export function PaymentPanel({
  price,
  priceLabel = "Report Price",
  emphasis = false,
  onPay,
}: {
  price: number
  priceLabel?: string
  emphasis?: boolean
  onPay: () => void
}) {
  const [method, setMethod] = useState("upi")

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-xl border border-orange-100 bg-[#fffaf3] p-[17px]">
        <div className="flex items-center justify-between">
          <span className="text-base font-semibold text-slate-900">{priceLabel}</span>
          <span
            className={
              emphasis ? "text-2xl font-semibold text-slate-900" : "text-base font-medium text-slate-900"
            }
          >
            {inr(price)}
          </span>
        </div>
        <button
          type="button"
          className="flex w-fit items-center gap-2 rounded-lg border border-dashed border-orange-600 px-4 py-2 text-sm font-medium text-orange-600"
        >
          <img alt="" src="/icons/coupon.png" className="h-[11px] w-3.5" />
          Apply Coupon
        </button>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-semibold text-slate-900">Payment Method</legend>
        {METHODS.map((m) => {
          const selected = method === m.id
          return (
            <label
              key={m.id}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border bg-white px-3.5 py-3.5 ${
                selected ? "border-orange-600" : "border-[#e7e5e4]"
              }`}
            >
              <input
                type="radio"
                name="payment-method"
                value={m.id}
                checked={selected}
                onChange={() => setMethod(m.id)}
                className="sr-only"
              />
              <span
                aria-hidden
                className={`flex size-[18px] items-center justify-center rounded-full border ${
                  selected ? "border-orange-600 bg-orange-600" : "border-slate-300"
                }`}
              >
                {selected && <span className="size-1.5 rounded-full bg-white" />}
              </span>
              <img alt="" src={m.icon} className="size-5" />
              <span className="flex-1 text-sm font-medium text-slate-900">{m.label}</span>
              {m.badge && (
                <span className="text-xs font-semibold tracking-wide text-orange-600">{m.badge}</span>
              )}
            </label>
          )
        })}
      </fieldset>

      <div className="flex flex-col items-center gap-3">
        <UIButton
          type="button"
          onClick={onPay}
          className="h-12 w-full rounded-xl bg-orange-600 text-base font-semibold text-white hover:bg-orange-600/90"
        >
          Pay {inr(price)}
        </UIButton>
        <p className="flex items-center gap-1.5 text-xs text-slate-400">
          <Lock className="size-3" aria-hidden /> 100% Secure &amp; Encrypted payment
        </p>
      </div>
    </div>
  )
}
