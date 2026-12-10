"use client"

import { useEffect, useRef, useState } from "react"
import { Lock } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { payNow, quoteCheckout, type Quote } from "../../app/payments/actions"
import { inrFromPaise } from "../../lib/data"

const METHODS = [
  { id: "upi", label: "UPI (GPay, PhonePe, etc.)", icon: "/icons/upi.svg", badge: "FASTEST" },
  { id: "card", label: "Credit / Debit Card", icon: "/icons/card.svg" },
  { id: "netbanking", label: "Net Banking", icon: "/icons/netbanking.svg" },
] as const

type Method = (typeof METHODS)[number]["id"]

export function PaymentPanel({
  purpose,
  refId,
  priceLabel = "Report Price",
  emphasis = false,
  disabled = false,
  onPaid,
}: {
  purpose: "report_order" | "consultation"
  refId: string | null
  priceLabel?: string
  emphasis?: boolean
  disabled?: boolean
  /** Called after the server confirmed the payment. */
  onPaid: () => void
}) {
  const [method, setMethod] = useState<Method>("upi")
  const [quote, setQuote] = useState<Quote | null>(null)
  const [coupon, setCoupon] = useState("")
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>()
  const [showCoupon, setShowCoupon] = useState(false)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [payError, setPayError] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)
  const paidRef = useRef(false)

  // Price always comes from the server (settings + coupon rules), never from the client.
  useEffect(() => {
    if (!refId) return
    let live = true
    quoteCheckout({ purpose, ref: refId }).then((r) => {
      if (!live) return
      if (r.quote) setQuote(r.quote)
      else setPayError(r.error ?? null)
    })
    return () => {
      live = false
    }
  }, [purpose, refId])

  async function applyCoupon() {
    if (!refId || !coupon.trim()) return
    setCouponError(null)
    const r = await quoteCheckout({ purpose, ref: refId, coupon: coupon.trim() })
    if (r.quote) {
      setQuote(r.quote)
      setAppliedCoupon(coupon.trim().toUpperCase())
      setShowCoupon(false)
    } else {
      setCouponError(r.error ?? "Couldn't apply that coupon.")
    }
  }

  async function pay() {
    if (!refId || paying || paidRef.current) return
    setPaying(true)
    setPayError(null)
    const r = await payNow({ purpose, ref: refId, coupon: appliedCoupon, method })
    if (r.ok) {
      paidRef.current = true
      onPaid()
      return
    }
    setPayError(r.error ?? "Payment failed.")
    setPaying(false)
  }

  const total = quote?.totalPaise ?? null
  const amountClass = emphasis ? "text-2xl font-semibold text-slate-900" : "text-base font-medium text-slate-900"

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-xl border border-orange-100 bg-[#fffaf3] p-[17px]">
        <div className="flex items-center justify-between">
          <span className="text-base font-semibold text-slate-900">{priceLabel}</span>
          <span className={amountClass}>{quote ? inrFromPaise(quote.basePaise) : "—"}</span>
        </div>
        {quote && quote.discountPaise > 0 && (
          <>
            <div className="flex items-center justify-between text-sm text-emerald-700">
              <span>Coupon {appliedCoupon}</span>
              <span>− {inrFromPaise(quote.discountPaise)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-orange-100 pt-3">
              <span className="text-base font-semibold text-slate-900">Total</span>
              <span className={amountClass}>{inrFromPaise(quote.totalPaise)}</span>
            </div>
          </>
        )}
        {showCoupon ? (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <input
                value={coupon}
                onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                aria-label="Coupon code"
                maxLength={32}
                className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-base uppercase outline-none focus:border-orange-600"
              />
              <UIButton type="button" onClick={applyCoupon} className="h-10 rounded-lg bg-orange-600 px-4 text-sm text-white">
                Apply
              </UIButton>
            </div>
            {couponError && (
              <p role="alert" className="text-xs text-red-600">
                {couponError}
              </p>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowCoupon(true)}
            className="flex w-fit items-center gap-2 rounded-lg border border-dashed border-orange-600 px-4 py-2 text-sm font-medium text-orange-600"
          >
            <img alt="" src="/icons/coupon.png" className="h-[11px] w-3.5" />
            {appliedCoupon ? "Change Coupon" : "Apply Coupon"}
          </button>
        )}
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
              {"badge" in m && m.badge && (
                <span className="text-xs font-semibold tracking-wide text-orange-600">{m.badge}</span>
              )}
            </label>
          )
        })}
      </fieldset>

      <div className="flex flex-col items-center gap-3">
        {payError && (
          <p role="alert" className="w-full text-center text-sm text-red-600">
            {payError}
          </p>
        )}
        <UIButton
          type="button"
          onClick={pay}
          disabled={disabled || paying || !refId || total === null}
          className="h-12 w-full rounded-xl bg-orange-600 text-base font-semibold text-white hover:bg-orange-600/90 disabled:opacity-60"
        >
          {paying ? "Processing…" : total === null ? "Pay" : `Pay ${inrFromPaise(total)}`}
        </UIButton>
        <p className="flex items-center gap-1.5 text-xs text-slate-400">
          <Lock className="size-3" aria-hidden /> 100% Secure &amp; Encrypted payment
        </p>
      </div>
    </div>
  )
}
