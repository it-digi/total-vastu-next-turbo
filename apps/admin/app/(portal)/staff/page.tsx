import { createClient } from "../../../lib/supabase/server"
import { ActionForm } from "../../../components/portal/action-form"
import { BTN, FIELD } from "../../../components/portal/styles"
import { grantRole, revokeRole } from "../actions"

export default async function StaffPage() {
  const supabase = await createClient()
  const { data } = await supabase
    .from("user_roles")
    .select("user_id, role, profiles!user_roles_user_id_fkey(phone, full_name, email)")
    .in("role", ["report_generator", "consultant"])
    .order("created_at")

  const section = (role: "report_generator" | "consultant", title: string) => (
    <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
      <h2 className="text-lg font-medium">{title}</h2>
      <ul className="mt-3 flex flex-col gap-2 text-sm">
        {(data ?? []).filter((r) => r.role === role).map((r) => (
          <li key={r.user_id} className="flex items-center justify-between gap-3">
            <span>{r.profiles?.full_name ?? "—"} <span className="text-slate-500">· {r.profiles?.phone ?? r.profiles?.email ?? r.user_id.slice(0, 8)}</span></span>
            <form action={revokeRole}>
              <input type="hidden" name="user" value={r.user_id} />
              <input type="hidden" name="role" value={role} />
              <button className="text-red-600 hover:underline">Revoke</button>
            </form>
          </li>
        ))}
        {!(data ?? []).some((r) => r.role === role) && <li className="text-slate-500">No one yet.</li>}
      </ul>
    </section>
  )

  return (
    <>
      <h1 className="text-2xl font-semibold">Staff</h1>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {section("report_generator", "Report generators")}
        {section("consultant", "Consultants")}
      </div>
      <section className="mt-6 max-w-xl rounded-[14px] border border-[#e2e2e4] bg-white p-5">
        <h2 className="text-lg font-medium">Grant a role</h2>
        <p className="mt-1 text-sm text-slate-600">The person must have signed in to a Total Vastu app once. A new consultant also needs a name and fee.</p>
        <ActionForm action={grantRole} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input name="phone" required inputMode="tel" placeholder="Mobile number" className={FIELD} />
          <select name="role" required defaultValue="report_generator" className={FIELD}>
            <option value="report_generator">Report generator</option>
            <option value="consultant">Consultant</option>
          </select>
          <input name="name" placeholder="Consultant name (new consultants)" className={FIELD} />
          <input name="fee" type="number" min="0" step="1" placeholder="Fee in ₹ (new consultants)" className={FIELD} />
          <button className={`${BTN} sm:col-span-2 sm:justify-self-start`}>Grant role</button>
        </ActionForm>
      </section>
    </>
  )
}
