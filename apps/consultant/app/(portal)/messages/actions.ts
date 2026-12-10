"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { requireConsultant } from "../../../lib/auth/consultant"
import { log } from "../../../lib/logger"
import { createAdminClient } from "../../../lib/supabase/admin"
import { createClient } from "../../../lib/supabase/server"
import { myOrderIds } from "../../../lib/queries/orders"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"]
const MAX_BYTES = 5 * 1024 * 1024

export type ReplyState = { error?: string; ok?: boolean }

/** Answer a client question: the oldest unanswered one, or the latest when everything is answered. */
export async function sendReply(_prev: ReplyState, formData: FormData): Promise<ReplyState> {
  const orderId = String(formData.get("orderId") ?? "")
  const body = String(formData.get("body") ?? "").trim()
  const file = formData.get("file")
  if (!UUID.test(orderId)) return { error: "Something went wrong. Please try again." }
  if (body.length < 1 || body.length > 4000) return { error: "Write a reply between 1 and 4000 characters." }
  const me = await requireConsultant(`/messages/${orderId}`)
  if (!(await myOrderIds(me)).includes(orderId)) return { error: "You can't reply on this order." }

  const admin = createAdminClient()
  const { data: report } = await admin.from("reports").select("id").eq("order_id", orderId).maybeSingle()
  const { data: qs } = report
    ? await admin.from("questions").select("id, status, created_at").eq("report_id", report.id).order("created_at")
    : { data: null }
  const target = qs?.find((q) => q.status === "open") ?? qs?.at(-1)
  if (!target) return { error: "There is nothing to reply to." }

  const supabase = await createClient()
  let attachmentPath: string | null = null
  if (file instanceof File && file.size > 0) {
    if (!MIME.includes(file.type) || file.size > MAX_BYTES) return { error: "Attach an image or PDF up to 5 MB." }
    const name = file.name.replace(/[^\w.-]+/g, "_").slice(-80)
    attachmentPath = `${me.userId}/${randomUUID()}-${name}`
    const { error } = await supabase.storage.from("question-attachments").upload(attachmentPath, file, { contentType: file.type })
    if (error) {
      log.error("sendReply", "attachment upload failed", { orderId }, error)
      return { error: "Couldn't upload the attachment. Please try again." }
    }
  }

  const { error } = await supabase.from("question_replies").insert({ question_id: target.id, body, attachment_path: attachmentPath })
  if (error) {
    log.error("sendReply", "reply insert failed", { orderId, questionId: target.id }, error)
    return { error: "Couldn't send your reply. Please try again." }
  }
  revalidatePath("/", "layout")
  return { ok: true }
}
