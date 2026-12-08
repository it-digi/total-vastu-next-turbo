"use server"

import { z } from "zod"
import { getUserId } from "../../lib/auth/user"
import { CITIES, CITY_STATE } from "../../lib/data"
import { fail, log } from "../../lib/logger"
import { createClient } from "../../lib/supabase/server"

const COORDINATES_URL = `${(process.env.AI_API_URL || "https://ml-api.totalvastu.com").replace(/\/+$/, "")}/api/v1/extract-coordinates`

// The service follows the link it is given, so only Google Maps hosts are forwarded to it.
const isMapsLink = (value: string) => {
  const url = URL.parse(value)
  return url?.protocol === "https:" && /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2}))$/.test(url.hostname)
}

const coordinates = z.object({
  success: z.literal(true),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})

async function extractCoordinates(url: string) {
  try {
    const res = await fetch(COORDINATES_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) throw new Error(`service returned ${res.status}`)
    const { latitude, longitude } = coordinates.parse(await res.json())
    return { latitude, longitude }
  } catch (e) {
    log.error("extractCoordinates", "request failed", undefined, e)
    return null
  }
}

const mapsLink = z
  .string()
  .trim()
  .max(2048, "That link is too long")
  .refine((v) => !v || isMapsLink(v), "Paste a Google Maps share link")

const details = z.object({
  propertyType: z.enum(["residential", "industrial"]),
  propertyName: z.string().trim().min(1, "Enter a property name").max(120, "Property name is too long"),
  city: z.enum(CITIES as [string, ...string[]]),
  mapsUrl: mapsLink.optional(),
})

/**
 * Create the customer's draft order, or update the one they are still editing. A single SQL function
 * (`save_order_draft`) owns this: it upserts the property, resolves the product for the property
 * type, and serializes double submits, so nothing about it is trusted from the client.
 */
export async function saveOrderDetails(raw: unknown): Promise<{ orderId?: string; error?: string }> {
  const parsed = details.safeParse(raw)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the details." }
  const { propertyType, propertyName, city, mapsUrl } = parsed.data

  // Resolve the link before saving anything, so a bad link leaves the draft untouched.
  let location: { latitude: number; longitude: number } | null = null
  if (mapsUrl) {
    if (!(await getUserId())) return { error: "Your session expired. Please sign in again." }
    location = await extractCoordinates(mapsUrl)
    if (!location) return { error: "Couldn't read a location from that link. Check it, or leave the field empty." }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("save_order_draft", {
    p_property_type: propertyType,
    p_name: propertyName,
    p_city: city,
    p_state: CITY_STATE[city] ?? undefined,
  })
  if (error || !data) return { error: fail("saveOrderDetails", error ?? "no order returned") }
  if (location) {
    const { error } = await supabase.from("properties").update(location).eq("id", data.property_id).select("id").single()
    if (error) return { error: fail("saveOrderDetails", error) }
  }
  return { orderId: data.id }
}

const lateLocation = z.object({ orderId: z.uuid(), mapsUrl: mapsLink.min(1, "Paste a Google Maps share link") })

/** The link skipped while ordering. `save_property_location` allows it once, until the report is delivered. */
export async function saveLocation(orderId: unknown, mapsUrl: unknown): Promise<{ error?: string }> {
  const parsed = lateLocation.safeParse({ orderId, mapsUrl })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the link." }
  if (!(await getUserId())) return { error: "Your session expired. Please sign in again." }
  const location = await extractCoordinates(parsed.data.mapsUrl)
  if (!location) return { error: "Couldn't read a location from that link. Check it and try again." }

  const supabase = await createClient()
  const { error } = await supabase.rpc("save_property_location", {
    p_order: parsed.data.orderId,
    p_latitude: location.latitude,
    p_longitude: location.longitude,
  })
  if (error) return { error: fail("saveLocation", error) }
  return {}
}

const customerName = z.string().trim().min(1, "Enter your name").max(120, "Name is too long")

/** The name printed on the report. RLS limits the update to the customer's own profile. */
export async function saveCustomerName(raw: unknown): Promise<{ error?: string }> {
  const parsed = customerName.safeParse(raw)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check your name." }
  const userId = await getUserId()
  if (!userId) return { error: "Your session expired. Please sign in again." }

  const supabase = await createClient()
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data }).eq("id", userId).select("id").single()
  if (error) return { error: fail("saveCustomerName", error) }
  return {}
}
