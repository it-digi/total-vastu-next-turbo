import { OrderShell } from "../../../components/order/order-shell"
import { ReviewStep } from "../../../components/order/review"

export default function ReviewPage() {
  return (
    <OrderShell current={5}>
      <ReviewStep />
    </OrderShell>
  )
}
