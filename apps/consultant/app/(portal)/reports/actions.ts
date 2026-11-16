"use server"

import { randomUUID } from "node:crypto"
import { redirect } from "next/navigation"
import type { Database } from "@repo/db/types"
import { requireConsultant } from "../../../lib/auth/consultant"
import { log } from "../../../lib/logger"
import { createAdminClient } from "../../../lib/supabase/admin"
import { createClient } from "../../../lib/supabase/server"
import { myOrderIds } from "../../../lib/queries/orders"
import { DIRECTIONS, PROPERTY_TYPES, type DirectionNote, type Remedy } from "../../../lib/queries/reports"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_PDF = 50 * 1024 * 1024
const enc = encodeURIComponent

/** Validate the order id and that this consultant works on it. Redirects away otherwise. */
async function guard(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "")
  if (!UUID.test(orderId)) redirect("/reports")
  const me = await requireConsultant(`/reports/${orderId}`)
  if (!(await myOrderIds(me)).includes(orderId)) redirect("/reports")
  const back = (step: number, error: string): never => redirect(`/reports/${orderId}?step=${step}&error=${enc(error)}`)
  return { me, orderId, back }
}

type DraftPatch = Omit<Database["public"]["Tables"]["report_drafts"]["Update"], "directions" | "remedies"> & { directions?: DirectionNote[]; remedies?: Remedy[] }

/** Update the draft, creating it on first save. (An upsert would need UPDATE rights on order_id.) */
async function saveDraft(orderId: string, patch: DraftPatch) {
  const supabase = await createClient()
  const { data: existing, error: readError } = await supabase.from("report_drafts").select("order_id").eq("order_id", orderId).maybeSingle()
  if (readError) return readError
  const { error } = existing
    ? await supabase.from("report_drafts").update(patch).eq("order_id", orderId)
    : await supabase.from("report_drafts").insert({ order_id: orderId, ...patch })
  return error
}

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max)

export async function saveAnalysis(formData: FormData): Promise<void> {
  const { orderId, back } = await guard(formData)
  const propertyType = text(formData.get("propertyType"), 20)
  const facing = text(formData.get("facing"), 20)
  const builtUpArea = text(formData.get("builtUpArea"), 40)
  const floors = text(formData.get("floors"), 3)
  if (!PROPERTY_TYPES.includes(propertyType as never)) back(1, "Choose a property type.")
  if (!DIRECTIONS.includes(facing as never)) back(1, "Choose the facing direction.")
  if (!builtUpArea) back(1, "Enter the built-up area.")
  if (!/^\d{1,2}$/.test(floors)) back(1, "Choose the number of floors.")
  const error = await saveDraft(orderId, { step: 2, analysis: { propertyType, facing, builtUpArea, floors } })
  if (error) {
    log.error("saveAnalysis", "draft save failed", { orderId }, error)
    back(1, "Couldn't save your progress.")
  }
  redirect(`/reports/${orderId}?step=2`)
}

export async function saveRecommendations(formData: FormData): Promise<void> {
  const { orderId, back } = await guard(formData)
  const directions: DirectionNote[] = []
  const remedies: Remedy[] = []
  for (let i = 0; i < 12; i++) {
    const direction = text(formData.get(`direction${i}`), 20)
    const note = text(formData.get(`note${i}`), 600)
    if (direction && note && DIRECTIONS.includes(direction as never)) directions.push({ direction, note })
    const title = text(formData.get(`title${i}`), 120)
    const detail = text(formData.get(`detail${i}`), 600)
    if (title) remedies.push({ title, detail })
  }
  if (directions.length === 0 && remedies.length === 0) back(2, "Add at least one direction note or remedy.")
  const error = await saveDraft(orderId, { step: 3, directions, remedies })
  if (error) {
    log.error("saveRecommendations", "draft save failed", { orderId }, error)
    back(2, "Couldn't save your progress.")
  }
  redirect(`/reports/${orderId}?step=3`)
}

/** Upload the report PDF. The `reports` bucket only accepts staff uploads, so it goes in with the service role after the checks above. */
export async function uploadReportPdf(formData: FormData): Promise<void> {
  const { me, orderId, back } = await guard(formData)
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) back(3, "Choose the report PDF.")
  const pdf = file as File
  if (pdf.type !== "application/pdf" || pdf.size > MAX_PDF) back(3, "Upload a PDF up to 50 MB.")
  const path = `${orderId}/${randomUUID()}.pdf`
  const { error: uploadError } = await createAdminClient().storage.from("reports").upload(path, pdf, { contentType: "application/pdf" })
  if (uploadError) {
    log.error("uploadReportPdf", "upload failed", { orderId, consultantId: me.consultantId }, uploadError)
    back(3, "Couldn't upload the PDF. Please try again.")
  }
  const error = await saveDraft(orderId, { step: 4, pdf_path: path, pdf_size_bytes: pdf.size })
  if (error) {
    log.error("uploadReportPdf", "draft save failed", { orderId }, error)
    back(3, "Couldn't save your progress.")
  }
  redirect(`/reports/${orderId}?step=4`)
}

/** Final step: store the structured report, publish the PDF and deliver the order (one SQL function, one transaction). */
export async function deliverReport(formData: FormData): Promise<void> {
  const { me, orderId, back } = await guard(formData)
  const supabase = await createClient()
  const { data: d } = await supabase.from("report_drafts").select("analysis, directions, remedies, pdf_path, pdf_size_bytes").eq("order_id", orderId).maybeSingle()
  if (!d?.pdf_path) back(3, "Upload the report PDF first.")
  const draft = d!
  const { error } = await supabase.rpc("consultant_deliver_report", {
    p_order: orderId,
    p_path: draft.pdf_path!,
    p_size: draft.pdf_size_bytes ?? 0,
    p_directions: draft.directions,
    p_remedies: draft.remedies,
    p_analysis: draft.analysis,
  })
  if (error) {
    log.error("deliverReport", "delivery failed", { orderId, consultantId: me.consultantId }, error)
    back(4, error.message.includes("order_not_deliverable") ? "This order can't be delivered in its current state." : "Couldn't send the report. Please try again.")
  }
  redirect("/reports?tab=delivered&sent=1")
}
