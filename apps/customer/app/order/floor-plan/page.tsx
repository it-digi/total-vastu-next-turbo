import { OrderShell } from "../../../components/order/order-shell"
import { FloorPlanStep } from "../../../components/order/floor-plan"

export default function FloorPlanPage() {
  return (
    <OrderShell current={3}>
      <FloorPlanStep />
    </OrderShell>
  )
}
