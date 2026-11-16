import "server-only"
import type { Me } from "../auth/consultant"
import { dayKey } from "../format"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"

/**
 * Consultants can read their own bookings through RLS, but not the client's profile, property or
 * uploaded files (those belong to the client). The portal reads them with the service role, so every
 * query here is scoped by `me.consultantId`, which comes from the verified session (`requireConsultant`).
 */

export type Bucket = "upcoming" | "in_progress" | "completed" | "cancelled"

export type Consultation = {
  id: string
  startsAt: string
  endsAt: string
  status: "confirmed" | "completed" | "cancelled" | "no_show"
  bucket: Bucket
  /** Join is offered from 15 minutes before the start until the end. */
  joinable: boolean
  started: boolean
  meetUrl: string | null
  feePaise: number
  orderId: string | null
  client: { id: string; name: string; avatarUrl: string | null }
  property: { name: string; city: string; state: string | null; addressLine: string | null; type: string } | null
}

const VISIBLE = ["confirmed", "completed", "cancelled", "no_show"] as const

/** A confirmed session that has started but was not closed yet is "in progress" until it is marked completed or no-show. */
export function bucketOf(status: Consultation["status"], startsAt: string, now = Date.now()): Bucket {
  if (status === "completed") return "completed"
  if (status === "cancelled" || status === "no_show") return "cancelled"
  return Date.parse(startsAt) <= now ? "in_progress" : "upcoming"
}

const SELECT =
  "id, user_id, order_id, starts_at, ends_at, status, meet_url, fee_paise, orders(properties(name, city, state, address_line, property_type))"

type Row = {
  id: string
  user_id: string
  order_id: string | null
  starts_at: string
  ends_at: string
  status: Consultation["status"]
  meet_url: string | null
  fee_paise: number
  orders: { properties: { name: string; city: string; state: string | null; address_line: string | null; property_type: string } | null } | null
}

async function withClients(rows: Row[]): Promise<Consultation[]> {
  if (rows.length === 0) return []
  const admin = createAdminClient()
  const ids = [...new Set(rows.map((r) => r.user_id))]
  const { data: profiles, error } = await admin.from("profiles").select("id, full_name, avatar_url, phone").in("id", ids)
  if (error) log.error("consultations", "client profiles lookup failed", { count: ids.length }, error)
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]))
  const now = Date.now()
  return rows.map((r) => {
    const p = r.orders?.properties
    const prof = byId.get(r.user_id)
    return {
      id: r.id,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      status: r.status,
      bucket: bucketOf(r.status, r.starts_at, now),
      joinable:
        r.status === "confirmed" && !!r.meet_url && now >= Date.parse(r.starts_at) - 15 * 60_000 && now < Date.parse(r.ends_at),
      started: Date.parse(r.starts_at) <= now,
      meetUrl: r.meet_url,
      feePaise: r.fee_paise,
      orderId: r.order_id,
      client: { id: r.user_id, name: prof?.full_name?.trim() || (prof?.phone ? `+${prof.phone}` : "Client"), avatarUrl: prof?.avatar_url ?? null },
      property: p ? { name: p.name, city: p.city, state: p.state, addressLine: p.address_line, type: p.property_type } : null,
    }
  })
}

export async function listConsultations(me: Me): Promise<Consultation[]> {
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select(SELECT)
    .eq("consultant_id", me.consultantId)
    .in("status", [...VISIBLE])
    .order("starts_at", { ascending: true })
    .limit(500)
    .returns<Row[]>()
  if (error) {
    log.error("consultations", "bookings lookup failed", { consultantId: me.consultantId }, error)
    return []
  }
  return withClients(data)
}

export type ConsultationDetail = Consultation & {
  clientPhone: string | null
  files: { id: string; kind: string; name: string; sizeBytes: number; mime: string; url: string | null }[]
}

export async function getConsultation(me: Me, id: string): Promise<ConsultationDetail | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("bookings")
    .select(SELECT)
    .eq("id", id)
    .eq("consultant_id", me.consultantId)
    .in("status", [...VISIBLE])
    .maybeSingle<Row>()
  if (error) log.error("consultations", "booking lookup failed", { bookingId: id }, error)
  if (!data) return null

  const [base] = await withClients([data])
  const [{ data: prof }, { data: files }] = await Promise.all([
    admin.from("profiles").select("phone").eq("id", data.user_id).maybeSingle(),
    data.order_id
      ? admin.from("order_files").select("id, kind, file_name, size_bytes, mime_type, storage_path").eq("order_id", data.order_id).order("created_at")
      : Promise.resolve({ data: [] as never[] }),
  ])

  const withUrls = await Promise.all(
    (files ?? []).map(async (f) => {
      const { data: signed } = await admin.storage.from("order-files").createSignedUrl(f.storage_path, 600)
      return { id: f.id, kind: f.kind, name: f.file_name, sizeBytes: f.size_bytes, mime: f.mime_type, url: signed?.signedUrl ?? null }
    }),
  )
  return { ...base!, clientPhone: prof?.phone ?? null, files: withUrls }
}

export type Dashboard = {
  today: Consultation[]
  reportsInProgress: number
  monthEarningsPaise: number
  pending: { id: string; title: string; subtitle: string; tag: string }[]
}

export async function getDashboard(me: Me): Promise<Dashboard> {
  const admin = createAdminClient()
  const all = await listConsultations(me)
  const todayKey = dayKey(new Date())
  const monthKey = todayKey.slice(0, 7)

  const today = all.filter((c) => c.status === "confirmed" && dayKey(c.startsAt) === todayKey)
  const monthEarningsPaise = all
    .filter((c) => c.status === "completed" && dayKey(c.startsAt).startsWith(monthKey))
    .reduce((sum, c) => sum + c.feePaise, 0)

  // Orders assigned to this consultant that are not finished, and open client questions on them.
  const { data: assigned, error } = await admin
    .from("order_assignments")
    .select("order_id, orders(status)")
    .eq("user_id", me.userId)
    .eq("role", "consultant")
  if (error) log.error("dashboard", "assignments lookup failed", { consultantId: me.consultantId }, error)
  const live = (assigned ?? []).filter((a) => {
    const s = (a.orders as { status?: string } | null)?.status
    return s && !["delivered", "cancelled", "refunded"].includes(s)
  })

  let pending: Dashboard["pending"] = []
  const orderIds = (assigned ?? []).map((a) => a.order_id)
  if (orderIds.length > 0) {
    const { data: reports } = await admin.from("reports").select("id, order_id, user_id").in("order_id", orderIds)
    const reportIds = (reports ?? []).map((r) => r.id)
    if (reportIds.length > 0) {
      const { data: questions } = await admin
        .from("questions")
        .select("id, report_id, user_id")
        .in("report_id", reportIds)
        .eq("status", "open")
      const userIds = [...new Set((questions ?? []).map((q) => q.user_id))]
      const { data: profiles } = userIds.length
        ? await admin.from("profiles").select("id, full_name").in("id", userIds)
        : { data: [] }
      const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name?.trim() || "Client"]))
      const perClient = new Map<string, number>()
      for (const q of questions ?? []) perClient.set(q.user_id, (perClient.get(q.user_id) ?? 0) + 1)
      pending = [...perClient].map(([uid, n]) => ({
        id: uid,
        title: "Review client questions",
        subtitle: names.get(uid) ?? "Client",
        tag: `${n} new question${n === 1 ? "" : "s"}`,
      }))
    }
  }

  return { today, reportsInProgress: live.length, monthEarningsPaise, pending }
}
