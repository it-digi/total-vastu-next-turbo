import Link from "next/link"
import { AlertTriangle, CalendarDays, FileText, IndianRupee, Star } from "lucide-react"
import { JoinLink } from "../../components/portal/join-button"
import { requireConsultant } from "../../lib/auth/consultant"
import { cap, fmtLongDate, fmtTime, greeting, inr } from "../../lib/format"
import { getDashboard } from "../../lib/queries/consultations"

export const dynamic = "force-dynamic"

function Stat({ icon, tint, label, value }: { icon: React.ReactNode; tint: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-[#ebe5df] bg-white p-5">
      <span className={`flex size-[52px] shrink-0 items-center justify-center rounded-xl ${tint}`}>{icon}</span>
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-[28px] font-bold leading-9 text-slate-900">{value}</p>
      </div>
    </div>
  )
}

export default async function DashboardPage() {
  const me = await requireConsultant("/")
  const d = await getDashboard(me)
  const firstName = me.name.replace(/^(dr|pandit|acharya)\.?\s+/i, "").split(" ")[0]

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[32px] font-bold leading-10 tracking-tight">
            {greeting()}, {me.name.startsWith("Dr") ? `Dr. ${firstName}` : firstName}!
          </h1>
          <p className="mt-1 text-[15px] text-slate-500">
            {d.today.length === 0
              ? "You have no consultations today."
              : `You have ${d.today.length} consultation${d.today.length === 1 ? "" : "s"} today.`}
          </p>
        </div>
        <p className="text-sm text-slate-500">{fmtLongDate(new Date())}</p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<CalendarDays className="size-6 text-orange-600" />} tint="bg-orange-50" label="Today's Consultations" value={String(d.today.length)} />
        <Stat icon={<FileText className="size-6 text-slate-500" />} tint="bg-slate-100" label="Reports in Progress" value={String(d.reportsInProgress)} />
        <Stat icon={<IndianRupee className="size-6 text-emerald-600" />} tint="bg-emerald-50" label="This Month's Earnings" value={inr(d.monthEarningsPaise)} />
        <Stat
          icon={<Star className="size-6 text-amber-500" />}
          tint="bg-amber-50"
          label={`Rating (${me.reviewCount} review${me.reviewCount === 1 ? "" : "s"})`}
          value={me.reviewCount ? me.rating.toFixed(1) : "—"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#ebe5df] bg-white p-6">
          <div className="flex items-center justify-between border-b border-[#ebe5df] pb-4">
            <h2 className="text-xl font-semibold text-slate-700">Today&apos;s Schedule</h2>
            <Link href="/consultations" className="text-xs font-medium text-orange-600">
              View All →
            </Link>
          </div>
          {d.today.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">Nothing scheduled for today.</p>
          ) : (
            <ul className="divide-y divide-[#ebe5df]">
              {d.today.map((c) => (
                <li key={c.id} className="flex items-center gap-4 py-4">
                  <span className="w-20 shrink-0 text-sm text-slate-500">{fmtTime(c.startsAt)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.client.name}</p>
                    <p className="truncate text-sm text-slate-500">
                      {c.property ? `${cap(c.property.type)} - ${c.property.name}` : "Consultation"}
                    </p>
                  </div>
                  {c.joinable ? (
                    <JoinLink url={c.meetUrl!} className="inline-flex h-10 items-center rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-600/90" />
                  ) : (
                    <Link href={`/consultations/${c.id}`} className="inline-flex h-10 items-center rounded-lg border border-[#ebe5df] px-5 text-sm font-medium">
                      View
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#ebe5df] bg-white p-6">
          <div className="border-b border-[#ebe5df] pb-4">
            <h2 className="text-xl font-semibold text-slate-700">Pending Actions</h2>
          </div>
          {d.pending.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">You&apos;re all caught up.</p>
          ) : (
            <ul className="divide-y divide-[#ebe5df]">
              {d.pending.map((p) => (
                <li key={p.id} className="flex items-center gap-4 py-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-500">
                    <AlertTriangle className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.title}</p>
                    <p className="truncate text-sm text-slate-500">{p.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-orange-600">{p.tag}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
