import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { AddCompass } from "../../../../components/order/add-compass"
import { PageShell } from "../../../../components/page-shell"
import { requireUserId } from "../../../../lib/auth/user"
import { canAddCompass } from "../../../../lib/compass"
import { createClient } from "../../../../lib/supabase/server"
import { isUuid } from "../../../../lib/uuid"

export default async function AddCompassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  await requireUserId(`/reports/${id}/compass`)

  const supabase = await createClient()
  const { data: order, error } = await supabase
    .from("orders")
    .select(
      "status, compass_entrance_deg, compass_entrance_cardinal, compass_center_deg, compass_center_cardinal, compass_last_wall_deg, compass_last_wall_cardinal",
    )
    .eq("id", id)
    .maybeSingle()
  if (error) throw error
  if (!order) notFound()
  if (!canAddCompass(order)) redirect(`/order/submitted?order=${id}`)

  const reading = (deg: number | null, cardinal: string | null) => (deg === null ? null : { deg, cardinal: cardinal ?? "" })

  return (
    <PageShell active="Reports" footer="© 2025 Total Vastu. Practical, authentic, and scientific space harmonisation.">
      <div className="mx-auto flex w-full max-w-[620px] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-stone-900">Add compass directions</h1>
          <p className="text-sm text-slate-500">Each direction can be saved once and can&apos;t be changed afterwards.</p>
        </div>
        <AddCompass
          orderId={id}
          initial={{
            entrance: reading(order.compass_entrance_deg, order.compass_entrance_cardinal),
            center: reading(order.compass_center_deg, order.compass_center_cardinal),
            lastWall: reading(order.compass_last_wall_deg, order.compass_last_wall_cardinal),
          }}
        />
        <Link href={`/order/submitted?order=${id}`} className="text-center text-sm font-medium text-orange-600">
          Back to order status
        </Link>
      </div>
    </PageShell>
  )
}
