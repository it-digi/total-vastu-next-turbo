import { admin } from "./supabase"
import type { TestOrder } from "./factories"

export type OrderStatus = "paid" | "data_verification" | "report_preparation" | "in_review" | "delivered" | "cancelled"

/** Move an order along the status machine as the service role does (the UI's own transitions are not under test here). */
export async function setStatus(order: TestOrder, status: OrderStatus) {
  const chain: OrderStatus[] = ["paid", "data_verification", "report_preparation", "in_review", "delivered"]
  const { data } = await admin.from("orders").select("status").eq("id", order.id).single()
  const from = chain.indexOf(data?.status as OrderStatus)
  const to = chain.indexOf(status)
  // walk forward one allowed step at a time (cancelled is reachable from anywhere)
  const steps = status === "cancelled" || from < 0 || to <= from ? [status] : chain.slice(from + 1, to + 1)
  for (const next of steps) {
    const { error } = await admin.from("orders").update({ status: next }).eq("id", order.id)
    if (error) throw new Error(`setStatus ${next}: ${error.message}`)
  }
}

/** The stored coordinates of the property an order belongs to. */
export async function storedLocation(order: TestOrder): Promise<{ latitude: number | null; longitude: number | null }> {
  const { data, error } = await admin.from("orders").select("properties(latitude, longitude)").eq("id", order.id).single()
  if (error) throw new Error(`storedLocation: ${error.message}`)
  const p = data.properties as unknown as { latitude: number | null; longitude: number | null }
  return { latitude: p.latitude === null ? null : Number(p.latitude), longitude: p.longitude === null ? null : Number(p.longitude) }
}

/** Roles a user currently holds. */
export async function rolesOf(userId: string): Promise<string[]> {
  const { data } = await admin.from("user_roles").select("role").eq("user_id", userId)
  return (data ?? []).map((r) => r.role as string).sort()
}

/** Mark an order delivered the way the database requires (a report row with a PDF path), without building a PDF. */
export async function forceDelivered(order: TestOrder) {
  const { error } = await admin.from("reports").insert({ order_id: order.id, user_id: order.customer.id, title: order.propertyName, pdf_path: `${order.id}/forced.pdf` })
  if (error) throw new Error(`forceDelivered report: ${error.message}`)
  await setStatus(order, "report_preparation")
  await setStatus(order, "delivered")
}
