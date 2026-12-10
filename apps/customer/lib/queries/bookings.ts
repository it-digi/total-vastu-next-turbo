import "server-only"
import { CITY_STATE, PROPERTY_PHOTO, type PropertyType } from "../data"
import { createClient } from "../supabase/server"

export type BookingView = {
  id: string
  consultant_id: string
  status: "pending_payment" | "confirmed" | "completed" | "cancelled" | "no_show"
  starts_at: string
  ends_at: string
  hold_expires_at: string | null
  meet_url: string | null
  fee_paise: number
  property: { title: string; location: string; type: PropertyType; image: string } | null
}

/** One of the signed-in customer's bookings (RLS), with the property it concerns. */
export async function getBooking(id: string): Promise<BookingView | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("bookings")
    .select(
      "id, consultant_id, status, starts_at, ends_at, hold_expires_at, meet_url, fee_paise, orders(properties(name, city, state, property_type))",
    )
    .eq("id", id)
    .maybeSingle()
  if (!data) return null

  const o = data.orders?.properties ?? null
  const state = o ? (o.state ?? CITY_STATE[o.city]) : null
  return {
    id: data.id,
    consultant_id: data.consultant_id,
    status: data.status,
    starts_at: data.starts_at,
    ends_at: data.ends_at,
    hold_expires_at: data.hold_expires_at,
    meet_url: data.meet_url,
    fee_paise: data.fee_paise,
    property: o
      ? {
          title: o.name,
          location: state ? `${o.city}, ${state}` : o.city,
          type: o.property_type,
          image: PROPERTY_PHOTO[o.property_type].image,
        }
      : null,
  }
}
