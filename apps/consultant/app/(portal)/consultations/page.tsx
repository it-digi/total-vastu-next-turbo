import Link from "next/link"
import { JoinLink } from "../../../components/portal/join-button"
import { Avatar } from "../../../components/portal/avatar"
import { StatusPill } from "../../../components/portal/status-pill"
import { requireConsultant } from "../../../lib/auth/consultant"
import { cap, fmtDayTime } from "../../../lib/format"
import { listConsultations, type Bucket } from "../../../lib/queries/consultations"

export const dynamic = "force-dynamic"

const TABS: { id: Bucket; label: string }[] = [
  { id: "upcoming", label: "Upcoming" },
  { id: "in_progress", label: "In Progress" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
]

export default async function ConsultationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireConsultant("/consultations")
  const { tab } = await searchParams
  const active = TABS.find((t) => t.id === tab)?.id ?? "upcoming"
  const all = await listConsultations(me)
  const count = (b: Bucket) => all.filter((c) => c.bucket === b).length
  // Upcoming reads oldest-first; the other tabs are history, newest first.
  const rows = all.filter((c) => c.bucket === active)
  if (active !== "upcoming") rows.reverse()

  return (
    <>
      <h1 className="text-[32px] font-bold leading-10 tracking-tight">Consultations</h1>
      <p className="mt-1 text-[15px] text-slate-500">Manage all your consultations.</p>

      <div role="tablist" aria-label="Filter consultations" className="mt-6 flex gap-6 overflow-x-auto border-b border-[#ebe5df]">
        {TABS.map((t) => (
          <Link
            key={t.id}
            role="tab"
            aria-selected={t.id === active}
            href={t.id === "upcoming" ? "/consultations" : `/consultations?tab=${t.id}`}
            className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-medium ${
              t.id === active ? "border-orange-600 text-orange-600" : "border-transparent text-slate-600"
            }`}
          >
            {t.label} ({count(t.id)})
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[#ebe5df] bg-white p-10 text-center text-sm text-slate-500">
          No {TABS.find((t) => t.id === active)!.label.toLowerCase()} consultations.
        </p>
      ) : (
        <div className="mt-6 overflow-hidden rounded-2xl border border-[#ebe5df] bg-white">
          <div className="hidden grid-cols-[1.1fr_1.4fr_1fr_1fr_1fr] items-center bg-[#fdfcf9] px-6 py-4 text-sm text-slate-500 md:grid">
            <span>Date &amp; Time</span>
            <span>Client</span>
            <span>Property Type</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>
          <ul className="divide-y divide-[#ebe5df]">
            {rows.map((c) => (
              <li key={c.id} className="grid items-center gap-3 px-6 py-4 md:grid-cols-[1.1fr_1.4fr_1fr_1fr_1fr]">
                <span className="text-sm text-slate-700">{fmtDayTime(c.startsAt)}</span>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={c.client.name} src={c.client.avatarUrl} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.client.name}</p>
                    <p className="truncate text-sm text-slate-500">{c.property?.name ?? "—"}</p>
                  </div>
                </div>
                <span className="text-sm text-slate-700">{c.property ? cap(c.property.type) : "—"}</span>
                <span>
                  <StatusPill c={c} />
                </span>
                <div className="flex items-center gap-2 md:justify-end">
                  <Link href={`/consultations/${c.id}`} className="inline-flex h-9 items-center rounded-lg border border-[#ebe5df] px-5 text-sm font-medium">
                    View
                  </Link>
                  {c.joinable && (
                    <JoinLink url={c.meetUrl!} className="inline-flex h-9 items-center rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-600/90" />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
