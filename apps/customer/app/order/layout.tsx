import type { Metadata } from "next"
import { OrderProvider } from "../../components/order/order-context"

/** The order flow needs sign-in and is personal: keep it out of search results. */
export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function OrderLayout({ children }: { children: React.ReactNode }) {
  return <OrderProvider>{children}</OrderProvider>
}
