import Link from "next/link"
import { Avatar } from "../../../components/portal/avatar"
import { requireConsultant } from "../../../lib/auth/consultant"
import { cap, fmtDayTime, timeAgo } from "../../../lib/format"
import { listThreads } from "../../../lib/queries/messages"

export const dynamic = "force-dynamic"

const HOUR = 3_600_000

export default async function MessagesPage() {
  const me = await requireConsultant("/messages")
  const threads = await listThreads(me)

  return (
    <>
      <h1 className="text-[32px] font-bold leading-10 tracking-tight">Messages</h1>
      <p className="mt-1 text-[15px] text-slate-500">Questions your clients asked about their reports.</p>

      {threads.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[#ebe5df] bg-white p-10 text-center text-sm text-slate-500">No client questions yet.</p>
      ) : (
        <ul className="mt-6 divide-y divide-[#ebe5df] overflow-hidden rounded-2xl border border-[#ebe5df] bg-white">
          {threads.map((t) => {
            const age = t.waitingMs
            const tone = age < 2 * HOUR ? "bg-emerald-50 text-emerald-700" : age < 6 * HOUR ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"
            return (
              <li key={t.orderId} className="grid items-center gap-3 px-6 py-4 lg:grid-cols-[1.4fr_1fr_1.4fr_1.2fr_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={t.client.name} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{t.client.name}</p>
                    <p className="truncate text-sm text-slate-500">{t.property?.name ?? "—"}</p>
                  </div>
                  {t.property && <span className="hidden rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-600 xl:inline">{cap(t.property.type)}</span>}
                </div>
                <span className="text-sm text-slate-700">{t.appointmentAt ? fmtDayTime(t.appointmentAt) : "—"}</span>
                <div className="min-w-0 text-sm">
                  <p className="truncate font-semibold">{t.property?.name ?? "—"}</p>
                  <p className="truncate text-slate-500">{[t.property?.city, t.property?.state].filter(Boolean).join(", ")}</p>
                </div>
                <span>
                  {t.openCount > 0 ? (
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${tone}`}>
                      {t.openCount} New Message{t.openCount === 1 ? "" : "s"} · {timeAgo(t.oldestOpenAt!)}
                    </span>
                  ) : (
                    <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">Answered</span>
                  )}
                </span>
                <Link href={`/messages/${t.orderId}`} className="inline-flex h-9 items-center justify-center rounded-lg border border-[#ebe5df] px-4 text-sm font-medium">
                  View Message
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
