import Link from "next/link"
import { createClient } from "../../lib/supabase/server"
import { StatusPill } from "../../components/portal/status-pill"
import { STATUS_LABEL, fmtDateTime, inr } from "../../lib/format"
import type { Database } from "@repo/db/types"

type Status = Database["public"]["Enums"]["order_status"]
const FILTERS: Status[] = ["paid", "data_verification", "report_preparation", "delivered", "cancelled", "refunded"]

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  const supabase = await createClient()
  let q = supabase
    .from("orders")
    .select("id, order_number, status, amount_paise, submitted_at, profiles(phone, full_name), properties(name, city), order_assignments(role)")
    .neq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(200)
  if (status && (FILTERS as string[]).includes(status)) q = q.eq("status", status as Status)
  const { data: orders, error } = await q
  if (error) throw error

  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium ${active ? "bg-orange-600 text-white" : "bg-white text-slate-700 ring-1 ring-[#e2e2e4] hover:bg-orange-50"}`

  return (
    <>
      <h1 className="text-2xl font-semibold">Orders</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/" className={chip(!status)}>All</Link>
        {FILTERS.map((s) => (
          <Link key={s} href={`/?status=${s}`} className={chip(status === s)}>{STATUS_LABEL[s]}</Link>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto rounded-[14px] border border-[#e2e2e4] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#e2e2e4] text-xs uppercase text-slate-500">
            <tr>
              {["Order", "Customer", "Property", "Amount", "Status", "Staff", "Submitted"].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(orders ?? []).map((o) => {
              const roles = new Set((o.order_assignments ?? []).map((a) => a.role))
              return (
                <tr key={o.id} className="border-b border-[#f1f1f3] last:border-0 hover:bg-orange-50/40">
                  <td className="px-4 py-3 font-medium"><Link href={`/orders/${o.id}`} className="text-orange-600 hover:underline">{o.order_number}</Link></td>
                  <td className="px-4 py-3">{o.profiles?.full_name ?? o.profiles?.phone ?? "—"}</td>
                  <td className="px-4 py-3">{o.properties?.name}, {o.properties?.city}</td>
                  <td className="px-4 py-3">{inr(o.amount_paise)}</td>
                  <td className="px-4 py-3"><StatusPill status={o.status} /></td>
                  <td className="px-4 py-3 text-slate-600">
                    {roles.has("report_generator") ? "Generator ✓" : "Generator —"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{fmtDateTime(o.submitted_at)}</td>
                </tr>
              )
            })}
            {!orders?.length && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No orders.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
