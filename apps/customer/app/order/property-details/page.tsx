import { OrderShell } from "../../../components/order/order-shell"
import { PropertyDetailsStep } from "../../../components/order/property-details"
import { requireUserId } from "../../../lib/auth/user"
import { createClient } from "../../../lib/supabase/server"

export default async function PropertyDetailsPage() {
  const userId = await requireUserId("/order/property-details")
  const supabase = await createClient()
  const { data, error } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle()
  if (error) throw error

  return (
    <OrderShell current={2} footer>
      <PropertyDetailsStep initialName={data?.full_name ?? ""} />
    </OrderShell>
  )
}
