"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireSession } from "../../lib/auth/user"
import { friendlyError } from "../../lib/errors"
import { log } from "../../lib/logger"
import { createClient } from "../../lib/supabase/server"

const input = z.object({
  orderId: z.uuid(),
  body: z.string().trim().min(1, "Please type your question.").max(500),
  attachmentPath: z.string().max(300).optional(),
})

/** Ask the (single) free follow-up question on a delivered report. Quota is enforced in Postgres. */
export async function askQuestion(raw: unknown): Promise<{ questionId?: string; error?: string; limitReached?: boolean }> {
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid question." }
  const { orderId, body, attachmentPath } = parsed.data
  await requireSession()

  const supabase = await createClient()
  const { data: report } = await supabase.from("reports").select("id").eq("order_id", orderId).maybeSingle()
  if (!report) return { error: "Report not found." }

  const { data, error } = await supabase
    .from("questions")
    .insert({ report_id: report.id, body, attachment_path: attachmentPath ?? null })
    .select("id")
    .single()
  if (error) {
    if (error.message.includes("free_question_limit_reached")) return { limitReached: true, error: friendlyError(error.message) }
    log.error("askQuestion", "insert failed", { orderId }, error)
    return { error: "Couldn't send your question. Please try again." }
  }
  revalidatePath(`/reports/${orderId}/questions`)
  return { questionId: data.id }
}
