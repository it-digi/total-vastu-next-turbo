import "server-only"
import type { Json } from "@repo/db"
import { stubServices } from "../app-env"

export type CaptureInput = { id: string; amountPaise: number; method: string | null }
export type CaptureResult = { providerPaymentId: string; raw?: Json }

export interface PaymentProvider {
  name: string
  /** Collect the money for an already-priced payment row. Throws if it could not be captured. */
  capture(input: CaptureInput): Promise<CaptureResult>
}

/** Dev provider: instantly "captures". Used in development and staging (stubbed services). */
const stubProvider: PaymentProvider = {
  name: "stub",
  async capture({ id }) {
    return { providerPaymentId: `stub_${id}`, raw: { stub: true } }
  },
}

export function getPaymentProvider(): PaymentProvider {
  // Development and staging never contact a real gateway; production must configure one.
  if (stubServices) return stubProvider
  const configured = process.env.PAYMENTS_PROVIDER
  if (!configured || configured === "stub") throw new Error("payments_not_configured")
  // Razorpay / Stripe adapters plug in here. Real gateways must ALSO confirm via a signed webhook
  // that calls the same `mark_payment_paid` function; never trust the browser redirect.
  throw new Error("payments_not_configured")
}
