import Link from "next/link"
import { notFound } from "next/navigation"
import { createClient } from "../../../../lib/supabase/server"
import { StatusPill } from "../../../../components/portal/status-pill"
import { ActionForm } from "../../../../components/portal/action-form"
import { BTN, FIELD } from "../../../../components/portal/styles"
import { STATUS_LABEL, fmtDateTime, inr } from "../../../../lib/format"
import { assignOrder, setOrderStatus } from "../../actions"

const BOOKING_LABEL: Record<string, string> = { pending_payment: "Awaiting payment", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", no_show: "No-show" }
const FILE_LABEL: Record<string, string> = {
  floor_plan: "Floor plan",
  compass_entrance: "Compass: entrance",
  compass_center: "Compass: centre",
  compass_last_wall: "Compass: last wall",
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, amount_paise, submitted_at, paid_at, delivered_at, profiles(phone, full_name), properties(name, city, property_type), products(name)")
    .eq("id", id)
    .maybeSingle()
  if (!order) notFound()

  const [assignments, events, files, transitions, generators, bookings] = await Promise.all([
    supabase.from("order_assignments").select("role, user_id, assigned_at").eq("order_id", id),
    supabase.from("order_events").select("id, status, note, created_at").eq("order_id", id).order("id"),
    supabase.from("order_files").select("id, kind, file_name, size_bytes").eq("order_id", id).order("created_at"),
    supabase.from("order_transitions").select("to_status, allowed_roles").eq("from_status", order.status),
    supabase.from("user_roles").select("user_id, profiles!user_roles_user_id_fkey(phone, full_name, email)").eq("role", "report_generator"),
    supabase.from("bookings").select("id, status, starts_at, consultants(name)").eq("order_id", id).order("starts_at", { ascending: false }),
  ])

  const assigned = new Map((assignments.data ?? []).map((a) => [a.role, a]))
  const generatorOptions = (generators.data ?? []).map((g) => ({ id: g.user_id, label: g.profiles?.full_name ?? g.profiles?.phone ?? g.profiles?.email ?? g.user_id }))
  const adminMoves = (transitions.data ?? []).filter((t) => t.allowed_roles.includes("admin")).map((t) => t.to_status)
  const staffable = ["paid", "data_verification", "report_preparation"].includes(order.status)

  return (
    <>
      <Link href="/" className="text-sm text-orange-600 hover:underline">← Orders</Link>
      <div className="mt-2 flex items-center gap-3">
        <h1 className="text-2xl font-semibold">{order.order_number}</h1>
        <StatusPill status={order.status} />
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {order.products?.name} · {inr(order.amount_paise)} · {order.profiles?.full_name ?? "Customer"} ({order.profiles?.phone ?? "no phone"}) · {order.properties?.name}, {order.properties?.city}
      </p>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
          <h2 className="text-lg font-medium">Assignment</h2>
          <ActionForm action={assignOrder} className="mt-4">
            <input type="hidden" name="order" value={order.id} />
            <input type="hidden" name="role" value="report_generator" />
            <label className="text-sm font-medium" htmlFor="u-generator">Report generator</label>
            <div className="mt-1 flex gap-2">
              <select key={assigned.get("report_generator")?.user_id} id="u-generator" name="user" required defaultValue={assigned.get("report_generator")?.user_id ?? ""} className={`${FIELD} flex-1`}>
                <option value="" disabled>{generatorOptions.length ? "Choose…" : "No one has this role yet (see Staff)"}</option>
                {generatorOptions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <button className={BTN}>{assigned.has("report_generator") ? "Reassign" : "Assign"}</button>
            </div>
            {!assigned.has("report_generator") && staffable && (
              <p className="mt-1 text-xs text-slate-500">Unassigned: any generator can also claim it from their queue.</p>
            )}
          </ActionForm>
        </section>

        <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
          <h2 className="text-lg font-medium">Status</h2>
          {adminMoves.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No admin action is available in this state.</p>
          ) : (
            <ActionForm action={setOrderStatus} className="mt-3 flex flex-col gap-3">
              <input type="hidden" name="order" value={order.id} />
              <select name="status" required defaultValue="" className={FIELD}>
                <option value="" disabled>Move to…</option>
                {adminMoves.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <input name="note" maxLength={1000} placeholder="Note (optional)" className={FIELD} />
              <button className={`${BTN} self-start`}>Update status</button>
            </ActionForm>
          )}
        </section>

        <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
          <h2 className="text-lg font-medium">Customer uploads</h2>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm">
            {(files.data ?? []).map((f) => (
              <li key={f.id} className="flex justify-between gap-3">
                <span>{FILE_LABEL[f.kind] ?? f.kind}: <span className="text-slate-600">{f.file_name}</span></span>
                <span className="text-slate-500">{Math.max(1, Math.round(f.size_bytes / 1024))} KB</span>
              </li>
            ))}
            {!files.data?.length && <li className="text-slate-500">None.</li>}
          </ul>
        </section>

        <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
          <h2 className="text-lg font-medium">Consultations</h2>
          <p className="mt-1 text-xs text-slate-500">A consultant sees this report only through a paid booking attached to the order.</p>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm">
            {(bookings.data ?? []).map((b) => (
              <li key={b.id} className="flex justify-between gap-3">
                <span>{b.consultants?.name ?? "Consultant"} <span className="text-slate-500">· {fmtDateTime(b.starts_at)}</span></span>
                <span className="text-slate-600">{BOOKING_LABEL[b.status] ?? b.status}</span>
              </li>
            ))}
            {!bookings.data?.length && <li className="text-slate-500">None booked.</li>}
          </ul>
        </section>

        <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
          <h2 className="text-lg font-medium">Timeline</h2>
          <ol className="mt-3 flex flex-col gap-2 text-sm">
            {(events.data ?? []).map((e) => (
              <li key={e.id}>
                <span className="font-medium">{STATUS_LABEL[e.status]}</span> <span className="text-slate-500">· {fmtDateTime(e.created_at)}</span>
                {e.note && <p className="text-slate-600">“{e.note}”</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  )
}
