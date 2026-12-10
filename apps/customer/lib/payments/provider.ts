import "server-only"
import type { Json } from "@repo/db"
import { stubServices } from "../app-env"
import { log } from "../logger"

export type CaptureInput = { id: string; amountPaise: number; method: string | null }
export type CaptureResult = { providerPaymentId: string; raw?: Json }

export interface PaymentProvider {
  name: string
  /** Collect the money for an already-priced payment row. Throws if it could not be captured. */
  capture(input: CaptureInput): Promise<CaptureResult>
}

/** Instantly "captures". Used in development and staging, and in production while there is no Razorpay key. */
const stubProvider: PaymentProvider = {
  name: "stub",
  async capture({ id }) {
    return { providerPaymentId: `stub_${id}`, raw: { stub: true } }
  },
}

export function getPaymentProvider(): PaymentProvider {
  // Development and staging never contact a real gateway.
  if (stubServices) return stubProvider
  // No Razorpay key: checkout is free. Orders are still marked paid and invoiced.
  if (!process.env.RAZORPAY_KEY_ID?.trim()) {
    log.warn("payments", "RAZORPAY_KEY_ID is empty: no money is collected")
    return stubProvider
  }
  // Razorpay / Stripe adapters plug in here. Real gateways must ALSO confirm via a signed webhook
  // that calls the same `mark_payment_paid` function; never trust the browser redirect.
  throw new Error("payments_not_configured")
}
