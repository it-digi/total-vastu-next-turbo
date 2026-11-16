import "server-only"
import type { Me } from "../auth/consultant"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"
import { myOrderIds } from "./orders"

/** Client questions arrive on delivered reports; a consultant answers the ones on their orders. */

type Prop = { name: string; city: string; state: string | null; property_type: string } | null

export type Thread = {
  orderId: string
  reportId: string
  client: { id: string; name: string }
  property: { name: string; city: string; state: string | null; type: string } | null
  appointmentAt: string | null
  openCount: number
  oldestOpenAt: string | null
  waitingMs: number
  lastAt: string
}

export type Message = {
  id: string
  from: "client" | "team"
  body: string
  at: string
  attachmentUrl: string | null
  questionId: string
  open: boolean
}

type Q = { id: string; report_id: string; user_id: string; body: string; attachment_path: string | null; status: string; created_at: string }

export async function listThreads(me: Me): Promise<Thread[]> {
  const admin = createAdminClient()
  const orderIds = await myOrderIds(me)
  if (orderIds.length === 0) return []

  const { data: reports, error } = await admin
    .from("reports")
    .select("id, order_id, user_id, orders(properties(name, city, state, property_type))")
    .in("order_id", orderIds)
    .returns<{ id: string; order_id: string; user_id: string; orders: { properties: Prop } | null }[]>()
  if (error) log.error("messages", "reports lookup failed", { consultantId: me.consultantId }, error)
  if (!reports?.length) return []

  const reportIds = reports.map((r) => r.id)
  const [{ data: questions }, { data: profiles }, { data: bookings }] = await Promise.all([
    admin.from("questions").select("id, report_id, user_id, body, attachment_path, status, created_at").in("report_id", reportIds).returns<Q[]>(),
    admin.from("profiles").select("id, full_name, phone").in("id", [...new Set(reports.map((r) => r.user_id))]),
    admin.from("bookings").select("order_id, starts_at").eq("consultant_id", me.consultantId).in("order_id", orderIds).order("starts_at", { ascending: false }),
  ])
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name?.trim() || (p.phone ? `+${p.phone}` : "Client")]))
  const appt = new Map<string, string>()
  for (const b of bookings ?? []) if (b.order_id && !appt.has(b.order_id)) appt.set(b.order_id, b.starts_at)

  const threads: Thread[] = []
  for (const r of reports) {
    const qs = (questions ?? []).filter((q) => q.report_id === r.id)
    if (qs.length === 0) continue
    const open = qs.filter((q) => q.status === "open").sort((a, b) => a.created_at.localeCompare(b.created_at))
    const p = r.orders?.properties
    threads.push({
      orderId: r.order_id,
      reportId: r.id,
      client: { id: r.user_id, name: names.get(r.user_id) ?? "Client" },
      property: p ? { name: p.name, city: p.city, state: p.state, type: p.property_type } : null,
      appointmentAt: appt.get(r.order_id) ?? null,
      openCount: open.length,
      oldestOpenAt: open[0]?.created_at ?? null,
      waitingMs: open[0] ? Date.now() - Date.parse(open[0].created_at) : 0,
      lastAt: qs.map((q) => q.created_at).sort().at(-1)!,
    })
  }
  // Needs-reply first (oldest waiting first), then the rest by latest activity.
  return threads.sort((a, b) =>
    a.openCount && b.openCount ? a.oldestOpenAt!.localeCompare(b.oldestOpenAt!) : b.openCount - a.openCount || b.lastAt.localeCompare(a.lastAt),
  )
}

export async function getThread(me: Me, orderId: string): Promise<{ thread: Thread; messages: Message[] } | null> {
  if (!(await myOrderIds(me)).includes(orderId)) return null
  const thread = (await listThreads(me)).find((t) => t.orderId === orderId)
  if (!thread) return null

  const admin = createAdminClient()
  const { data: qs } = await admin
    .from("questions")
    .select("id, report_id, user_id, body, attachment_path, status, created_at")
    .eq("report_id", thread.reportId)
    .order("created_at")
    .returns<Q[]>()
  const ids = (qs ?? []).map((q) => q.id)
  const { data: replies } = ids.length
    ? await admin.from("question_replies").select("id, question_id, body, attachment_path, created_at").in("question_id", ids).order("created_at")
    : { data: [] }

  const sign = async (path: string | null) =>
    path ? ((await admin.storage.from("question-attachments").createSignedUrl(path, 600)).data?.signedUrl ?? null) : null

  const messages: Message[] = [
    ...(await Promise.all((qs ?? []).map(async (q) => ({
      id: q.id, from: "client" as const, body: q.body, at: q.created_at, attachmentUrl: await sign(q.attachment_path), questionId: q.id, open: q.status === "open",
    })))),
    ...(await Promise.all((replies ?? []).map(async (r) => ({
      id: r.id, from: "team" as const, body: r.body, at: r.created_at, attachmentUrl: await sign(r.attachment_path), questionId: r.question_id, open: false,
    })))),
  ].sort((a, b) => a.at.localeCompare(b.at))
  return { thread, messages }
}

/** Question ids whose answer is still owed (for the sidebar badge). */
export async function openQuestionCount(me: Me): Promise<number> {
  return (await listThreads(me)).reduce((n, t) => n + t.openCount, 0)
}
