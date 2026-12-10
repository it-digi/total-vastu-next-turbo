import { OrderShell } from "../../../components/order/order-shell"
import { PropertyTypeStep } from "../../../components/order/property-type"

export default function PropertyTypePage() {
  return (
    <OrderShell current={1}>
      <PropertyTypeStep />
    </OrderShell>
  )
}
