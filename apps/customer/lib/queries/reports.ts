import "server-only"
import { cache } from "react"
import { canAddCompass } from "../compass"
import { CITY_STATE, PROPERTY_PHOTO, type PropertyType, type Report } from "../data"
import { fmtShortDate } from "../format"
import { canAddLocation } from "../location"
import { createClient } from "../supabase/server"

type OrderRow = {
  id: string
  order_number: string
  status: string
  expected_delivery_at: string | null
  delivered_at: string | null
  compass_entrance_deg: number | null
  compass_center_deg: number | null
  compass_last_wall_deg: number | null
  properties: { property_type: PropertyType; name: string; city: string; state: string | null; latitude: number | null } | null
}

const COLUMNS = "id, order_number, status, expected_delivery_at, delivered_at, compass_entrance_deg, compass_center_deg, compass_last_wall_deg, properties(property_type, name, city, state, latitude)"

export function toReport(o: OrderRow): Report {
  const done = o.status === "delivered"
  const p = o.properties ?? { property_type: "residential" as const, name: "Property", city: "", state: null, latitude: null }
  const photo = PROPERTY_PHOTO[p.property_type]
  const state = p.state ?? CITY_STATE[p.city]
  return {
    id: o.id,
    orderNumber: o.order_number,
    title: p.name,
    location: state ? `${p.city}, ${state}` : p.city,
    propertyType: p.property_type,
    status: done ? "completed" : "in-progress",
    note: done
      ? o.delivered_at
        ? `Delivered ${fmtShortDate(o.delivered_at)}`
        : "Delivered"
      : o.expected_delivery_at
        ? `Expected by ${fmtShortDate(o.expected_delivery_at)}`
        : "Processing",
    image: photo.image,
    listImage: photo.listImage,
    deliveredAt: o.delivered_at,
    canAddCompass: canAddCompass(o),
    canAddLocation: canAddLocation(o),
  }
}

/** Paid orders (in progress or delivered) for the signed-in customer. RLS scopes to their own rows. */
export async function listReports(): Promise<Report[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("orders")
    .select(COLUMNS)
    .in("status", ["paid", "data_verification", "report_preparation", "in_review", "delivered"])
    .order("created_at", { ascending: false })
  if (error) throw error
  return (data ?? []).map((o) => toReport(o))
}

export const getReportCard = cache(async (orderId: string): Promise<Report | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.from("orders").select(COLUMNS).eq("id", orderId).maybeSingle()
  if (error) throw error
  return data ? toReport(data) : null
})
