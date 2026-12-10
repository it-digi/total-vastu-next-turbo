"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronRight } from "lucide-react"
import { PaymentPanel } from "../payments/payment-panel"
import { useOrder } from "./order-context"

export function ReviewStep() {
  const router = useRouter()
  const order = useOrder()
  const [paid, setPaid] = useState(false)
  // Deep-linking here without a saved draft (or after paying): nothing to review.
  useEffect(() => {
    if (order.ready && !order.orderId && !paid) router.replace("/order/property-details")
  }, [order.ready, order.orderId, paid, router])
  const compassCount = Object.values(order.compass).filter(Boolean).length
  const complete = order.floorPlans.length > 0
  const title = order.propertyName || "Your property"
  const type = order.propertyType === "industrial" ? "Industrial" : "Residential"
  const image = order.propertyType === "industrial" ? "/photos/office.png" : "/photos/apartment.jpg"

  const rows = [
    { label: "Floor Plan", value: `${order.floorPlans.length} file${order.floorPlans.length === 1 ? "" : "s"} uploaded` },
    { label: "Compass Direction", value: `${compassCount} direction${compassCount === 1 ? "" : "s"} recorded` },
  ]

  return (
    <div className="mx-auto w-full max-w-[640px] rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.7px] text-slate-900">
          Review your details
        </h1>
        <p className="text-sm text-slate-500">Please confirm your information before payment.</p>
      </div>

      <div className="mt-5 flex items-center gap-4 rounded-xl border border-[#ebe5df] bg-[#faf8f5] p-4">
        <img alt="" src={image} className="size-20 shrink-0 rounded-lg object-cover" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-lg font-semibold text-slate-900">{title}</p>
          <p className="text-sm text-slate-600">{order.city}</p>
          <span className="w-fit rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 text-xs font-medium text-orange-700">
            {type}
          </span>
        </div>
        <Link href="/order/property-details" className="self-center text-sm font-medium text-orange-600">
          Edit
        </Link>
      </div>

      <ul className="mt-5">
        {rows.map((row) => (
          <li key={row.label} className="border-b border-[#f1ece6] first:border-t">
            <Link href="/order/floor-plan" className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-slate-600">{row.label}</span>
              <span className="flex items-center gap-1.5 font-medium text-slate-900">
                {row.value}
                <ChevronRight className="size-4 text-slate-400" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-5">
        <PaymentPanel
          purpose="report_order"
          refId={order.orderId}
          emphasis
          disabled={!order.ready || !complete}
          onPaid={() => {
            const id = order.orderId
            setPaid(true)
            order.reset()
            router.push(`/order/submitted?order=${id}`)
          }}
        />
        {!complete && order.ready && order.orderId && !paid && (
          <p role="alert" className="mt-3 text-center text-sm text-amber-700">
            Please upload your floor plan to continue.{" "}
            <Link href="/order/floor-plan" className="font-medium underline">
              Go back
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}
