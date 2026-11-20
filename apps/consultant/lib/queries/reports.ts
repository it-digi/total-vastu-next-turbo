import "server-only"
import type { Me } from "../auth/consultant"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"
import { listConsultations, type Consultation } from "./consultations"
import { myOrderIds } from "./orders"

export type DirectionNote = { direction: string; note: string }
export type Remedy = { title: string; detail: string }
export type ReportRow = Consultation & { orderId: string }

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

/**
 * Reports the consultant can open: one row per order that is attached to one of their consultations and whose
 * report has been delivered (a PDF exists). The row carries the latest consultation for that order.
 */
export async function listReportRows(me: Me): Promise<ReportRow[]> {
  const rows = (await listConsultations(me)).filter((c): c is ReportRow => !!c.orderId && c.status !== "cancelled" && c.status !== "no_show")
  if (rows.length === 0) return []
  const { data, error } = await createAdminClient()
    .from("reports")
    .select("order_id")
    .in("order_id", [...new Set(rows.map((r) => r.orderId))])
    .not("pdf_path", "is", null)
    .not("delivered_at", "is", null)
  if (error) log.error("reports", "reports lookup failed", { consultantId: me.consultantId }, error)
  const ready = new Set((data ?? []).map((r) => r.order_id))
  const seen = new Set<string>()
  return rows
    .filter((r) => ready.has(r.orderId))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    .filter((r) => (seen.has(r.orderId) ? false : (seen.add(r.orderId), true)))
}

export type ReportData = {
  order: { id: string; orderNumber: string; propertyType: string; name: string; address: string }
  client: string
  consultationId: string
  startsAt: string
  version: number
  pages: number | null
  sizeBytes: number | null
  deliveredAt: string | null
  pdfUrl: string | null
  analysis: Record<string, unknown>
  directions: DirectionNote[]
  remedies: Remedy[]
}

/** The delivered report of an order attached to one of this consultant's consultations, or null. */
export async function getReport(me: Me, orderId: string): Promise<ReportData | null> {
  if (!(await myOrderIds(me)).includes(orderId)) return null
  const admin = createAdminClient()
  const [{ data: o }, { data: rep }] = await Promise.all([
    admin.from("orders").select("id, order_number, user_id, properties(name, property_type, address_line, city, state)").eq("id", orderId).maybeSingle(),
    admin.from("reports").select("current_version, pdf_path, pdf_size_bytes, page_count, directions_summary, remedies, delivered_at").eq("order_id", orderId).maybeSingle(),
  ])
  if (!o || !rep?.pdf_path || !rep.delivered_at) return null
  const [{ data: prof }, { data: booking }, signed] = await Promise.all([
    admin.from("profiles").select("full_name, phone").eq("id", o.user_id).maybeSingle(),
    admin.from("bookings").select("id, starts_at").eq("consultant_id", me.consultantId).eq("order_id", orderId).in("status", ["confirmed", "completed"]).order("starts_at", { ascending: false }).limit(1).maybeSingle(),
    admin.storage.from("reports").createSignedUrl(rep.pdf_path, 3600),
  ])
  const { directions, ...analysis } = (rep.directions_summary ?? {}) as Record<string, unknown>
  const p = o.properties
  return {
    order: {
      id: o.id,
      orderNumber: o.order_number,
      propertyType: p?.property_type ?? "residential",
      name: p?.name ?? "Property",
      address: [p?.address_line, p?.city, p?.state].filter(Boolean).join(", "),
    },
    client: prof?.full_name?.trim() || (prof?.phone ? `+${prof.phone}` : "Client"),
    consultationId: booking?.id ?? "",
    startsAt: booking?.starts_at ?? "",
    version: rep.current_version,
    pages: rep.page_count,
    sizeBytes: rep.pdf_size_bytes,
    deliveredAt: rep.delivered_at,
    pdfUrl: signed.data?.signedUrl ?? null,
    analysis,
    directions: arr<DirectionNote>(directions),
    remedies: arr<Remedy>(rep.remedies),
  }
}
