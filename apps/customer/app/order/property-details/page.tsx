import { OrderShell } from "../../../components/order/order-shell"
import { PropertyDetailsStep } from "../../../components/order/property-details"

export default function PropertyDetailsPage() {
  return (
    <OrderShell current={2} footer>
      <PropertyDetailsStep />
    </OrderShell>
  )
}
