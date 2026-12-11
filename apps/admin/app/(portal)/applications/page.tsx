import Link from "next/link"
import { createClient } from "../../../lib/supabase/server"
import { fmtDateTime } from "../../../lib/format"
import { APPLICATION_STATUSES as FILTERS, ApplicationStatus, applicationStatusLabel } from "../../../components/portal/application-status"

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  const supabase = await createClient()
  // Only masked columns here: the encrypted numbers are opened on the detail page alone.
  let q = supabase
    .from("consultant_applications")
    .select("id, full_name, phone, age, experience_years, qualification, status, created_at")
    .order("created_at", { ascending: false })
    .limit(200)
  if (status && (FILTERS as readonly string[]).includes(status)) q = q.eq("status", status)
  const { data, error } = await q
  if (error) throw error

  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium ${active ? "bg-orange-600 text-white" : "bg-white text-slate-700 ring-1 ring-[#e2e2e4] hover:bg-orange-50"}`

  return (
    <>
      <h1 className="text-2xl font-semibold">Consultant applications</h1>
      <p className="mt-1 text-sm text-slate-600">Submitted through the consultant form link (totalvastu.com/consultant_form).</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/applications" className={chip(!status)}>All</Link>
        {FILTERS.map((s) => (
          <Link key={s} href={`/applications?status=${s}`} className={chip(status === s)}>{applicationStatusLabel(s)}</Link>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto rounded-[14px] border border-[#e2e2e4] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#e2e2e4] text-xs uppercase text-slate-500">
            <tr>
              {["Name", "Mobile", "Age", "Experience", "Qualification", "Status", "Submitted"].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((a) => (
              <tr key={a.id} className="border-b border-[#f1f1f3] last:border-0 hover:bg-orange-50/40">
                <td className="px-4 py-3 font-medium"><Link href={`/applications/${a.id}`} className="text-orange-600 hover:underline">{a.full_name}</Link></td>
                <td className="px-4 py-3">+91 {a.phone}</td>
                <td className="px-4 py-3">{a.age}</td>
                <td className="px-4 py-3">{a.experience_years} {a.experience_years === 1 ? "year" : "years"}</td>
                <td className="max-w-[260px] truncate px-4 py-3 text-slate-600" title={a.qualification}>{a.qualification}</td>
                <td className="px-4 py-3"><ApplicationStatus status={a.status} /></td>
                <td className="px-4 py-3 text-slate-600">{fmtDateTime(a.created_at)}</td>
              </tr>
            ))}
            {!data?.length && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No applications yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}

