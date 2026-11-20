"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { requireGenerator } from "../../lib/auth/user"
import { log } from "../../lib/logger"
import { createClient } from "../../lib/supabase/server"
import { isUuid } from "../../lib/uuid"

export type ActionResult = { ok: true } | { ok: false; error: string }

/** SQL error -> something a generator can act on. The raw message is logged, never shown. */
function friendly(message: string): string {
  if (message.includes("already_assigned")) return "Another report generator already took this order."
  if (message.includes("order_not_claimable")) return "This order can't be claimed any more."
  if (message.includes("workspace_locked")) return "This order isn't open for editing."
  if (message.includes("order_not_in_preparation")) return "The report can only be delivered while it is being prepared."
  if (message.includes("invalid_order_transition")) return "The order isn't in the right stage for that."
  if (message.includes("forbidden")) return "You aren't assigned to this order."
  return "Something went wrong. Please try again."
}

/** Claim an unassigned order and start verification (paid -> data_verification), then open it. */
export async function claimTask(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "")
  if (!isUuid(orderId)) redirect("/")
  await requireGenerator("/")
  const supabase = await createClient()
  const claimed = await supabase.rpc("claim_order", { p_order: orderId })
  if (claimed.error) {
    log.warn("claimTask", "claim failed", { orderId }, claimed.error)
    redirect(`/?error=${encodeURIComponent(friendly(claimed.error.message))}`)
  }
  // Already past `paid` (e.g. an admin moved it): the move is simply not needed.
  const moved = await supabase.rpc("staff_set_order_status", { p_order: orderId, p_status: "data_verification" })
  if (moved.error && !moved.error.message.includes("invalid_order_transition")) {
    log.error("claimTask", "start verification failed", { orderId }, moved.error)
    redirect(`/?error=${encodeURIComponent(friendly(moved.error.message))}`)
  }
  redirect(`/tasks/${orderId}`)
}

/** "Data verified": data_verification -> report_preparation. */
export async function startPreparation(orderId: string): Promise<ActionResult> {
  if (!isUuid(orderId)) return { ok: false, error: "Unknown order." }
  await requireGenerator(`/tasks/${orderId}`)
  const supabase = await createClient()
  const { error } = await supabase.rpc("staff_set_order_status", { p_order: orderId, p_status: "report_preparation", p_note: "Data verified" })
  if (error) {
    log.error("startPreparation", "failed", { orderId }, error)
    return { ok: false, error: friendly(error.message) }
  }
  return { ok: true }
}

const Workspace = z.object({
  orderId: z.string().refine(isUuid),
  floorKey: z.string().refine(isUuid),
  page: z.number().int().min(1).max(500),
  geometry: z.record(z.string(), z.unknown()),
  review: z.record(z.string(), z.unknown()).nullable(),
})

/** Autosave of one floor (geometry + review edits). */
export async function saveWorkspace(input: z.input<typeof Workspace>): Promise<ActionResult> {
  const parsed = Workspace.safeParse(input)
  if (!parsed.success) return { ok: false, error: "Invalid workspace data." }
  const { orderId, floorKey, page, geometry, review } = parsed.data
  await requireGenerator(`/tasks/${orderId}`)
  const supabase = await createClient()
  const { error } = await supabase.rpc("save_report_workspace", {
    p_order: orderId,
    p_floor: floorKey,
    p_geometry: geometry as never,
    p_review: review as never,
    p_page: page,
  })
  if (error) {
    log.error("saveWorkspace", "failed", { orderId, floorKey }, error)
    return { ok: false, error: friendly(error.message) }
  }
  return { ok: true }
}

const Submit = z.object({
  orderId: z.string().refine(isUuid),
  path: z.string().max(200),
  size: z.number().int().positive().max(50 * 1024 * 1024),
  pages: z.number().int().positive().max(2000),
  analysis: z.record(z.string(), z.unknown()),
  directions: z.array(z.object({ direction: z.string().max(40), note: z.string().max(600) })).max(100),
  remedies: z.array(z.object({ title: z.string().max(160), detail: z.string().max(4000) })).max(200),
  notes: z.string().max(1000).optional(),
})

/** The PDF is already in the `reports` bucket (uploaded by the browser); this publishes it and delivers the order to the customer. */
export async function submitReport(input: z.input<typeof Submit>): Promise<ActionResult> {
  const parsed = Submit.safeParse(input)
  if (!parsed.success) return { ok: false, error: "Invalid report data." }
  const d = parsed.data
  await requireGenerator(`/tasks/${d.orderId}`)
  const supabase = await createClient()
  const { error } = await supabase.rpc("deliver_generated_report", {
    p_order: d.orderId,
    p_path: d.path,
    p_size: d.size,
    p_pages: d.pages,
    p_analysis: d.analysis as never,
    p_directions: d.directions,
    p_remedies: d.remedies,
    p_notes: d.notes?.trim() || undefined,
  })
  if (error) {
    log.error("submitReport", "failed", { orderId: d.orderId }, error)
    return { ok: false, error: friendly(error.message) }
  }
  return { ok: true }
}
