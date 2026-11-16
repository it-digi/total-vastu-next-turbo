import "server-only"
import type { Me } from "../auth/consultant"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"
import { listConsultations, type Consultation } from "./consultations"
import { myOrderIds } from "./orders"

export const DIRECTIONS = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"] as const
export const PROPERTY_TYPES = ["residential", "commercial", "industrial"] as const

export type Analysis = { propertyType?: string; builtUpArea?: string; facing?: string; floors?: string }
export type DirectionNote = { direction: string; note: string }
export type Remedy = { title: string; detail: string }
export type Draft = { step: number; analysis: Analysis; directions: DirectionNote[]; remedies: Remedy[]; pdfPath: string | null }

export type ReportState = "todo" | "draft" | "delivered"
export type ReportRow = Consultation & { orderId: string; reportState: ReportState }

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

/** Consultations that are tied to an order, with where the report for that order stands. */
export async function listReportRows(me: Me): Promise<ReportRow[]> {
  const admin = createAdminClient()
  const rows = (await listConsultations(me)).filter((c): c is Consultation & { orderId: string } => !!c.orderId && c.status !== "cancelled" && c.status !== "no_show")
  if (rows.length === 0) return []
  const ids = [...new Set(rows.map((r) => r.orderId))]
  const [orders, drafts] = await Promise.all([
    admin.from("orders").select("id, status").in("id", ids),
    admin.from("report_drafts").select("order_id").in("order_id", ids),
  ])
  if (orders.error) log.error("reports", "orders lookup failed", { consultantId: me.consultantId }, orders.error)
  // report_drafts exists after the consultant-portal migration; before it, everything is simply "todo".
  if (drafts.error) log.warn("reports", "drafts lookup failed", { consultantId: me.consultantId }, drafts.error)
  const status = new Map((orders.data ?? []).map((o) => [o.id, o.status]))
  const draft = new Set((drafts.data ?? []).map((d) => d.order_id))
  // One row per order: the latest consultation for it.
  const seen = new Set<string>()
  return rows
    .slice()
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    .filter((r) => (seen.has(r.orderId) ? false : (seen.add(r.orderId), true)))
    .map((r) => ({ ...r, reportState: status.get(r.orderId) === "delivered" ? "delivered" : draft.has(r.orderId) ? "draft" : "todo" }))
}

export type BuilderData = {
  order: { id: string; status: string; propertyType: string; name: string; address: string }
  client: string
  draft: Draft
  files: { id: string; kind: string; name: string; sizeBytes: number; url: string | null }[]
}

export async function getBuilder(me: Me, orderId: string): Promise<BuilderData | null> {
  if (!(await myOrderIds(me)).includes(orderId)) return null
  const admin = createAdminClient()
  const { data: o } = await admin
    .from("orders")
    .select("id, status, user_id, properties(name, city, state, address_line, property_type)")
    .eq("id", orderId)
    .maybeSingle()
  if (!o) return null
  const [{ data: d }, { data: prof }, { data: files }] = await Promise.all([
    admin.from("report_drafts").select("step, analysis, directions, remedies, pdf_path").eq("order_id", orderId).maybeSingle(),
    admin.from("profiles").select("full_name, phone").eq("id", o.user_id).maybeSingle(),
    admin.from("order_files").select("id, kind, file_name, size_bytes, storage_path").eq("order_id", orderId).order("created_at"),
  ])
  const p = o.properties
  const signed = await Promise.all(
    (files ?? []).map(async (f) => ({
      id: f.id,
      kind: f.kind,
      name: f.file_name,
      sizeBytes: f.size_bytes,
      url: (await admin.storage.from("order-files").createSignedUrl(f.storage_path, 600)).data?.signedUrl ?? null,
    })),
  )
  return {
    order: {
      id: o.id,
      status: o.status,
      propertyType: p?.property_type ?? "residential",
      name: p?.name ?? "Property",
      address: [p?.address_line, p?.city, p?.state].filter(Boolean).join(", "),
    },
    client: prof?.full_name?.trim() || (prof?.phone ? `+${prof.phone}` : "Client"),
    draft: {
      step: d?.step ?? 1,
      analysis: (d?.analysis ?? {}) as Analysis,
      directions: arr<DirectionNote>(d?.directions),
      remedies: arr<Remedy>(d?.remedies),
      pdfPath: d?.pdf_path ?? null,
    },
    files: signed,
  }
}
