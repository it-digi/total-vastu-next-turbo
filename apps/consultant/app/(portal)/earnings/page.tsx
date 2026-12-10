import Link from "next/link"
import { CalendarDays, Check, IndianRupee, Star } from "lucide-react"
import { requireConsultant } from "../../../lib/auth/consultant"
import { dayKey, inr } from "../../../lib/format"
import { getEarnings, labelOf, monthsEnding } from "../../../lib/queries/earnings"

export const dynamic = "force-dynamic"

const card = "rounded-2xl border border-[#ebe5df] bg-white"

function Stat({ icon, tint, value, label }: { icon: React.ReactNode; tint: string; value: string; label: string }) {
  return (
    <div className={`${card} flex items-center gap-4 p-5`}>
      <span className={`flex size-[52px] shrink-0 items-center justify-center rounded-xl ${tint}`}>{icon}</span>
      <div>
        <p className="text-[26px] font-bold leading-8">{value}</p>
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </div>
  )
}

export default async function EarningsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireConsultant("/earnings")
  const current = dayKey(new Date()).slice(0, 7)
  const requested = (await searchParams).month
  const months = monthsEnding(current, 12)
  const selected = requested && months.includes(requested) ? requested : current
  const e = await getEarnings(me, selected)
  const max = Math.max(...e.chart.map((m) => m.earnedPaise), 1)
  const change = e.prevPaise > 0 ? Math.round(((e.thisPaise - e.prevPaise) / e.prevPaise) * 100) : null

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-bold leading-10 tracking-tight">Earnings</h1>
          <p className="mt-1 text-[15px] text-slate-500">Track your earnings, payouts and transaction history.</p>
        </div>
        <details className="relative">
          <summary className="flex h-11 cursor-pointer list-none items-center gap-2 rounded-xl border border-[#ebe5df] bg-white px-4 text-sm font-medium">
            <CalendarDays className="size-4" aria-hidden /> {labelOf(selected)}
          </summary>
          <ul className="absolute right-0 top-12 z-10 max-h-72 w-48 overflow-y-auto rounded-xl border border-[#ebe5df] bg-white p-1.5 shadow-lg">
            {[...months].reverse().map((m) => (
              <li key={m}>
                <Link href={`/earnings?month=${m}`} className={`block rounded-lg px-3 py-2 text-sm hover:bg-orange-50 ${m === selected ? "font-semibold text-orange-600" : ""}`}>
                  {labelOf(m)}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<IndianRupee className="size-6 text-blue-600" />} tint="bg-blue-50" value={inr(e.thisPaise)} label={`${selected === current ? "This Month" : labelOf(selected, false)}${change === null ? "" : ` ${change >= 0 ? "+" : ""}${change}%`}`} />
        <Stat icon={<IndianRupee className="size-6 text-orange-600" />} tint="bg-orange-50" value={inr(e.totalPaise)} label="Total Earnings" />
        <Stat icon={<Check className="size-6 text-blue-600" />} tint="bg-blue-50" value={String(e.completed)} label="Completed Consultations" />
        <Stat icon={<Star className="size-6 text-amber-500" />} tint="bg-amber-50" value={me.reviewCount ? me.rating.toFixed(1) : "—"} label="Client Rating" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <section className={`${card} p-6`}>
          <h2 className="text-lg font-semibold">Earnings by Month</h2>
          <div className="mt-6 flex h-64 items-end gap-3 border-b border-[#ebe5df] px-2" role="img" aria-label={`Earnings for the last six months: ${e.chart.map((m) => `${m.label} ${inr(m.earnedPaise)}`).join(", ")}`}>
            {e.chart.map((m) => (
              <div key={m.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <span className="text-xs text-slate-500">{m.earnedPaise ? inr(m.earnedPaise) : ""}</span>
                <div className={`w-full max-w-14 rounded-t-md ${m.key === selected ? "bg-orange-600" : "bg-orange-300"}`} style={{ height: `${Math.max((m.earnedPaise / max) * 80, m.earnedPaise ? 4 : 1)}%` }} />
              </div>
            ))}
          </div>
          <div className="flex gap-3 px-2 pt-2 text-center text-xs text-slate-400">
            {e.chart.map((m) => (
              <span key={m.key} className="flex-1">{m.label}</span>
            ))}
          </div>
        </section>

        <section className={`${card} p-6`}>
          <h2 className="text-lg font-semibold">Recent Payouts</h2>
          {e.payouts.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No payouts yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#ebe5df]">
              {e.payouts.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-semibold">{labelOf(p.month)}</p>
                    <p className="text-sm text-slate-500">{p.paidAt ? `Paid on ${new Date(p.paidAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}` : "Pending"}</p>
                  </div>
                  <span className="font-semibold">{inr(p.amountPaise)}</span>
                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${p.status === "completed" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{p.status === "completed" ? "Completed" : "Pending"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
