import { OrderProvider } from "../../components/order/order-context"

export default function OrderLayout({ children }: { children: React.ReactNode }) {
  return <OrderProvider>{children}</OrderProvider>
}
