import { notFound, redirect } from "next/navigation"
import { PageShell } from "../../../components/page-shell"
import { RealtimeRefresh } from "../../../components/realtime-refresh"
import { SubmittedCard } from "../../../components/order/submitted"
import { canAddCompass } from "../../../lib/compass"
import { CITY_STATE } from "../../../lib/data"
import { canAddLocation } from "../../../lib/location"
import { createClient } from "../../../lib/supabase/server"
import { isUuid } from "../../../lib/uuid"

export default async function SubmittedPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order: orderId } = await searchParams
  if (!orderId || !isUuid(orderId)) redirect("/reports")

  const supabase = await createClient()
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, amount_paise, expected_delivery_at, compass_entrance_deg, compass_center_deg, compass_last_wall_deg, properties(name, city, state, latitude)")
    .eq("id", orderId)
    .maybeSingle()
  if (!order) notFound()
  if (order.status === "draft" || order.status === "awaiting_payment") redirect("/order/review")

  const { data: events } = await supabase
    .from("order_events")
    .select("status, created_at")
    .eq("order_id", orderId)
    .order("created_at")

  const prop = order.properties
  const state = prop?.state ?? (prop ? CITY_STATE[prop.city] : undefined)
  return (
    <PageShell
      footer={
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 sm:flex-row">
          <span>© 2026 Total Vastu. All ancient Vedic principles preserved with precision.</span>
          <span className="flex gap-6">
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
            <a href="#">Consultant Certification</a>
          </span>
        </div>
      }
    >
      {/* the timeline advances live as staff move the order through its stages */}
      <RealtimeRefresh
        channel={`order:${orderId}`}
        watch={[
          { table: "orders", filter: `id=eq.${orderId}` },
          { table: "order_events", filter: `order_id=eq.${orderId}`, event: "INSERT" },
        ]}
      />
      <SubmittedCard
        order={{
          orderNumber: order.order_number,
          title: prop?.name ?? "Your property",
          location: prop ? (state ? `${prop.city}, ${state}` : prop.city) : "",
          status: order.status,
          amountPaise: order.amount_paise,
          expectedDeliveryAt: order.expected_delivery_at,
          events: events ?? [],
          addCompassHref: canAddCompass(order) ? `/reports/${orderId}/compass` : null,
          addLocationHref: canAddLocation(order) ? `/reports/${orderId}/location` : null,
        }}
      />
    </PageShell>
  )
}
