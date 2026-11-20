import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Download, FileText, Video } from "lucide-react"
import { Avatar } from "../../../../components/portal/avatar"
import { StatusPill } from "../../../../components/portal/status-pill"
import { requireConsultant } from "../../../../lib/auth/consultant"
import { cap, fmtLongDate, fmtTime } from "../../../../lib/format"
import { getConsultation, type ConsultationDetail } from "../../../../lib/queries/consultations"
import { finishConsultation } from "../actions"

export const dynamic = "force-dynamic"

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "client", label: "Client Information" },
  { id: "property", label: "Property Details" },
  { id: "files", label: "Files & Plans" },
] as const

const AGENDA = [
  "Discuss client requirements",
  "Review uploaded floor plans",
  "Provide initial Vastu guidance",
  "Suggest remedial measures",
  "Q&A and next steps",
]

const KIND: Record<string, string> = {
  floor_plan: "Floor Plan",
  compass_entrance: "Compass: Entrance",
  compass_center: "Compass: Center",
  compass_last_wall: "Compass: Last Wall",
}

const card = "rounded-2xl border border-[#ebe5df] bg-white p-6"

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-1 font-medium">{value || "—"}</dd>
    </div>
  )
}

function Files({ files }: { files: ConsultationDetail["files"] }) {
  if (files.length === 0) return <p className="mt-4 text-sm text-slate-500">The client hasn&apos;t shared any files.</p>
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {files.map((f) => (
        <li key={f.id} className="overflow-hidden rounded-xl border border-[#ebe5df]">
          {f.mime.startsWith("image/") && f.url ? (
            <img alt={f.name} src={f.url} className="h-32 w-full object-cover" />
          ) : (
            <div className="flex h-32 items-center justify-center bg-slate-50 text-slate-400">
              <FileText className="size-8" aria-hidden />
            </div>
          )}
          <div className="p-3">
            <p className="truncate text-sm font-semibold">{KIND[f.kind] ?? f.kind}</p>
            <p className="truncate text-xs text-slate-500">
              {f.name} · {size(f.sizeBytes)}
            </p>
            {f.url && (
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-orange-600">
                Open <Download className="size-3" aria-hidden />
              </a>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

export default async function ConsultationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { id } = await params
  const me = await requireConsultant(`/consultations/${id}`)
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const c = await getConsultation(me, id)
  if (!c) notFound()
  const wanted = (await searchParams).tab
  const tab = TABS.find((t) => t.id === wanted)?.id ?? "overview"
  const floorPlan = c.files.find((f) => f.kind === "floor_plan" && f.url)
  const prop = c.property

  return (
    <>
      <Link href="/consultations" className="inline-flex items-center gap-2 text-sm text-slate-600">
        <ArrowLeft className="size-4" aria-hidden /> Back to Consultations
      </Link>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={c.client.name} src={c.client.avatarUrl} size={60} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[28px] font-bold leading-9 tracking-tight">{c.client.name}</h1>
              {prop && <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-600">{cap(prop.type)}</span>}
              <StatusPill c={c} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {fmtLongDate(c.startsAt)} · {fmtTime(c.startsAt)} - {fmtTime(c.endsAt)} · Video Call
            </p>
          </div>
        </div>
        {c.joinable && (
          <a
            href={c.meetUrl!}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-600/90"
          >
            <Video className="size-4" aria-hidden /> Join Session
          </a>
        )}
      </div>

      <div role="tablist" aria-label="Consultation sections" className="mt-6 flex gap-6 overflow-x-auto border-b border-[#ebe5df]">
        {TABS.map((t) => (
          <Link
            key={t.id}
            role="tab"
            aria-selected={t.id === tab}
            href={t.id === "overview" ? `/consultations/${c.id}` : `/consultations/${c.id}?tab=${t.id}`}
            className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-medium ${
              t.id === tab ? "border-orange-600 text-orange-600" : "border-transparent text-slate-600"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {tab === "overview" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <section className={card}>
            <h2 className="text-lg font-semibold">Property Overview</h2>
            {prop ? (
              <dl className="mt-4 grid gap-4">
                <Field label="Property" value={prop.name} />
                <Field label="Type" value={cap(prop.type)} />
                <Field label="Location" value={[prop.addressLine, prop.city, prop.state].filter(Boolean).join(", ")} />
              </dl>
            ) : (
              <p className="mt-4 text-sm text-slate-500">This session isn&apos;t linked to a report, so there are no property details.</p>
            )}
          </section>

          <section className={card}>
            <h2 className="text-lg font-semibold">Session Agenda</h2>
            <ol className="mt-4 flex flex-col gap-3">
              {AGENDA.map((a, i) => (
                <li key={a} className="flex items-center gap-3 text-sm text-slate-700">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-orange-50 text-xs font-semibold text-orange-600">{i + 1}</span>
                  {a}
                </li>
              ))}
            </ol>
          </section>

          <section className={card}>
            <h2 className="text-lg font-semibold">Quick Actions</h2>
            <div className="mt-4 flex flex-col gap-3">
              {c.orderId && (
                <Link href={`/reports/${c.orderId}`} className="flex h-11 items-center gap-3 rounded-xl border border-[#ebe5df] px-4 text-sm font-medium">
                  <FileText className="size-4" aria-hidden /> Open Vastu Report
                </Link>
              )}
              {floorPlan ? (
                <a href={floorPlan.url!} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center gap-3 rounded-xl border border-[#ebe5df] px-4 text-sm font-medium">
                  <FileText className="size-4" aria-hidden /> Open Floor Plan
                </a>
              ) : (
                <p className="text-sm text-slate-500">No floor plan was shared.</p>
              )}
              {c.status === "confirmed" && c.started && (
                <div className="flex gap-2">
                  {(
                    [
                      ["completed", "Mark completed", "bg-orange-600 font-semibold text-white hover:bg-orange-600/90"],
                      ["no_show", "No-show", "border border-[#ebe5df] font-medium"],
                    ] as const
                  ).map(([status, label, cls]) => (
                    <form key={status} action={finishConsultation} className="flex-1">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="status" value={status} />
                      <button type="submit" className={`h-11 w-full rounded-xl text-sm ${cls}`}>
                        {label}
                      </button>
                    </form>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className={`${card} lg:col-span-3`}>
            <h2 className="text-lg font-semibold">Files Shared by Client ({c.files.length})</h2>
            <Files files={c.files} />
          </section>
        </div>
      )}

      {tab === "client" && (
        <section className={`${card} mt-6`}>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" value={c.client.name} />
            <Field label="Phone" value={c.clientPhone ? `+${c.clientPhone}` : null} />
          </dl>
        </section>
      )}

      {tab === "property" && (
        <section className={`${card} mt-6`}>
          {prop ? (
            <dl className="grid gap-5 sm:grid-cols-2">
              <Field label="Property name" value={prop.name} />
              <Field label="Property type" value={cap(prop.type)} />
              <Field label="Address" value={prop.addressLine} />
              <Field label="City" value={prop.city} />
              <Field label="State" value={prop.state} />
            </dl>
          ) : (
            <p className="text-sm text-slate-500">This session isn&apos;t linked to a report.</p>
          )}
        </section>
      )}

      {tab === "files" && (
        <section className={`${card} mt-6`}>
          <h2 className="text-lg font-semibold">Files &amp; Plans ({c.files.length})</h2>
          <Files files={c.files} />
        </section>
      )}
    </>
  )
}
