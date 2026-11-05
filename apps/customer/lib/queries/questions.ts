import "server-only"
import { createClient } from "../supabase/server"

export type QuestionThread = {
  id: string
  body: string
  status: "open" | "answered"
  created_at: string
  attachment_url: string | null
  replies: { id: string; body: string; created_at: string; attachment_url: string | null }[]
}

/** Free questions included with a report = the allowance of the product that was bought. */
export async function getFreeQuestionLimit(orderId: string): Promise<number> {
  const supabase = await createClient()
  const { data } = await supabase.from("orders").select("products(free_questions)").eq("id", orderId).maybeSingle()
  return data?.products?.free_questions ?? 1
}

/** Questions + staff replies for one report, with signed URLs for any attachments. */
export async function getQuestionThreads(orderId: string): Promise<{ threads: QuestionThread[]; reportId: string | null }> {
  const supabase = await createClient()
  const { data: report } = await supabase.from("reports").select("id").eq("order_id", orderId).maybeSingle()
  if (!report) return { threads: [], reportId: null }

  const { data: questions } = await supabase
    .from("questions")
    .select("id, body, status, created_at, attachment_path, question_replies(id, body, created_at, attachment_path)")
    .eq("report_id", report.id)
    .order("created_at")

  const paths = (questions ?? []).flatMap((q) => [q.attachment_path, ...q.question_replies.map((r) => r.attachment_path)]).filter((p): p is string => Boolean(p))
  const signed = paths.length ? (await supabase.storage.from("question-attachments").createSignedUrls(paths, 3600)).data : []
  const url = (p: string | null) => (p ? (signed?.find((s) => s.path === p)?.signedUrl ?? null) : null)

  return {
    reportId: report.id,
    threads: (questions ?? []).map((q) => ({
      id: q.id,
      body: q.body,
      status: q.status,
      created_at: q.created_at,
      attachment_url: url(q.attachment_path),
      replies: [...q.question_replies]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((r) => ({ id: r.id, body: r.body, created_at: r.created_at, attachment_url: url(r.attachment_path) })),
    })),
  }
}
