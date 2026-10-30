"use client"

import { SubmittedCard } from "./submitted"
import { useOrder } from "./order-context"

export function SubmittedClient() {
  const order = useOrder()
  return (
    <SubmittedCard
      title={order.propertyName || "3 BHK Apartment"}
      location={`${order.city}${order.city === "Mohali" ? ", Punjab" : ""}`}
    />
  )
}
