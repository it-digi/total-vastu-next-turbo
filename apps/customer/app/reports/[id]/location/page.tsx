import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { AddLocation } from "../../../../components/order/add-location"
import { PageShell } from "../../../../components/page-shell"
import { requireUserId } from "../../../../lib/auth/user"
import { canAddLocation } from "../../../../lib/location"
import { createClient } from "../../../../lib/supabase/server"
import { isUuid } from "../../../../lib/uuid"

export default async function AddLocationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  await requireUserId(`/reports/${id}/location`)

  const supabase = await createClient()
  const { data: order, error } = await supabase.from("orders").select("status, properties(latitude)").eq("id", id).maybeSingle()
  if (error) throw error
  if (!order) notFound()
  if (!canAddLocation(order)) redirect(`/order/submitted?order=${id}`)

  return (
    <PageShell active="Reports" footer="© 2026 Total Vastu. Practical, authentic, and scientific space harmonisation.">
      <div className="mx-auto flex w-full max-w-[620px] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-stone-900">Add property location</h1>
          <p className="text-sm text-slate-500">The location can be saved once and can&apos;t be changed afterwards.</p>
        </div>
        <AddLocation orderId={id} />
        <Link href={`/order/submitted?order=${id}`} className="text-center text-sm font-medium text-orange-600">
          Back to order status
        </Link>
      </div>
    </PageShell>
  )
}
