import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Paperclip } from "lucide-react"
import { Avatar } from "../../../../components/portal/avatar"
import { ReplyForm } from "../../../../components/portal/reply-form"
import { requireConsultant } from "../../../../lib/auth/consultant"
import { cap, fmtDayTime } from "../../../../lib/format"
import { getThread } from "../../../../lib/queries/messages"

export const dynamic = "force-dynamic"

export default async function ThreadPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  const me = await requireConsultant(`/messages/${orderId}`)
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound()
  const data = await getThread(me, orderId)
  if (!data) notFound()
  const { thread, messages } = data

  return (
    <>
      <Link href="/messages" className="inline-flex items-center gap-2 text-sm text-slate-600">
        <ArrowLeft className="size-4" aria-hidden /> Back to Messages
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#ebe5df] pb-4">
        <div className="flex items-center gap-3">
          <Avatar name={thread.client.name} size={44} />
          <div>
            <p className="font-semibold">{thread.client.name}</p>
            <p className="text-sm text-slate-500">{thread.property?.name ?? "—"}</p>
          </div>
          {thread.property && <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-600">{cap(thread.property.type)}</span>}
        </div>
        {thread.property && (
          <div className="text-right">
            <p className="text-lg font-semibold">{thread.property.name}</p>
            <p className="text-sm text-slate-500">{[thread.property.city, thread.property.state].filter(Boolean).join(", ")}</p>
          </div>
        )}
      </div>

      <ul className="mt-6 flex flex-col gap-5">
        {messages.map((m) => (
          <li key={m.id} className={m.from === "client" ? "max-w-[640px]" : "ml-auto w-full max-w-[720px]"}>
            {m.from === "client" ? (
              <div className="rounded-2xl bg-slate-100 px-5 py-4 text-[17px]">{m.body}</div>
            ) : (
              <div className="rounded-2xl border border-[#ebe5df] bg-white p-5">
                <p className="border-b border-[#ebe5df] pb-2 text-sm font-semibold">
                  Team Response <span className="ml-2 rounded bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-600">Vastu Specialist</span>
                </p>
                <p className="mt-3 whitespace-pre-wrap text-[15px] leading-6 text-slate-700">{m.body}</p>
              </div>
            )}
            {m.attachmentUrl && (
              <a href={m.attachmentUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-orange-600">
                <Paperclip className="size-3.5" aria-hidden /> Attachment
              </a>
            )}
            <p className={`mt-1 text-xs text-slate-400 ${m.from === "team" ? "text-right" : ""}`}>{fmtDayTime(m.at)}</p>
          </li>
        ))}
      </ul>

      <div className="mt-8">
        <ReplyForm orderId={orderId} />
      </div>
    </>
  )
}
