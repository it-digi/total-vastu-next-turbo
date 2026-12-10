"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, ChevronRight, Clock, Paperclip, Settings, Zap } from "lucide-react"
import { UIButton } from "@repo/ui/ui-button"
import { askQuestion } from "../../app/reports/actions"
import type { Report } from "../../lib/data"
import { goToSignIn } from "../../lib/auth/expired"
import { createClient } from "../../lib/supabase/client"
import { EXTENSION } from "../order/upload-utils"

const SUGGESTIONS = [
  "Is my kitchen placement in Agni corner auspicious?",
  "Can you suggest remedy colors for the master bedroom?",
  "What should I place in the North-East Ishanya zone?",
  "How can I balance energy near the main entrance?",
]
const MAX = 500

export function AskQuestion({ report, freeLeft }: { report: Report; freeLeft: number }) {
  const router = useRouter()
  const [text, setText] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send() {
    if (!text.trim() || sending) return
    setSending(true)
    setError(null)

    let attachmentPath: string | undefined
    if (file) {
      if (!EXTENSION[file.type] || file.size > 5 * 1024 * 1024) {
        setError("Attach a PDF, JPG or PNG up to 5 MB.")
        setSending(false)
        return
      }
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        await goToSignIn()
        return
      }
      const path = `${userData.user.id}/${crypto.randomUUID()}.${EXTENSION[file.type]}`
      const up = await supabase.storage.from("question-attachments").upload(path, file, { contentType: file.type })
      if (up.error) {
        setError("Couldn't upload the attachment. Please try again.")
        setSending(false)
        return
      }
      attachmentPath = path
    }

    const res = await askQuestion({ orderId: report.id, body: text, attachmentPath })
    if (res.questionId || res.limitReached) {
      router.push(`/reports/${report.id}/questions${res.questionId ? `?question=${res.questionId}` : ""}`)
      return
    }
    setError(res.error ?? "Couldn't send your question.")
    setSending(false)
  }

  return (
    <div className="mx-auto w-full max-w-[832px]">
      <Link href="/reports" className="-my-3 inline-flex min-h-11 items-center gap-2 text-sm text-slate-600">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>

      <section className="mt-6 rounded-3xl border border-[#ebe5df] bg-white p-5 sm:p-8">
        <div className="flex items-start gap-4 rounded-xl border border-[#ebe5df] bg-[#faf8f5] p-5">
          <img alt="" src={report.image} className="size-20 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-slate-900">{report.title}</p>
            <p className="mt-1 text-sm text-slate-600">{report.location}</p>
            <span className="mt-2 inline-block rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 text-xs font-medium text-orange-700">
              {report.propertyType === "industrial" ? "Industrial" : "Residential"}
            </span>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Link href="/reports" className="text-xs font-medium text-orange-600">
              Change
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <span className="size-1.5 rounded-full bg-emerald-500" /> {freeLeft} free question{freeLeft === 1 ? "" : "s"} available
            </span>
          </div>
        </div>

        <div className="mt-6 flex gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white shadow-md">
            <Settings className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">Vastu Consultant</p>
            <p className="mt-1 max-w-[480px] text-base leading-6 text-slate-700">
              Namaste! I&apos;m your Vastu Consultant. How can I assist you with your {report.title} report today?
            </p>
          </div>
        </div>

        <p className="mt-8 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <Zap className="size-3.5 text-orange-500" aria-hidden /> Suggested questions
        </p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {SUGGESTIONS.map((q) => (
            <li key={q}>
              <button
                type="button"
                onClick={() => setText(q)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#ebe5df] bg-white px-3.5 py-3 text-left text-xs leading-4 text-slate-700 hover:border-orange-300"
              >
                {q}
                <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-8 rounded-xl border border-[#ebe5df] bg-[#fdfcf9]">
          <label htmlFor="question" className="sr-only">
            Ask a question about your report
          </label>
          <textarea
            id="question"
            value={text}
            maxLength={MAX}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask a question about your report..."
            className="h-24 w-full resize-none rounded-t-xl bg-transparent p-4 text-base text-slate-900 outline-none placeholder:text-slate-400"
          />
          <div className="mx-3 flex items-center gap-4 border-t border-[#ebe5df] py-3 text-xs text-slate-500">
            <label className="flex cursor-pointer items-center gap-2">
              <Paperclip className="size-4" aria-hidden />
              <span className="max-w-[140px] truncate">{file?.name ?? "Attach photo / plan"}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <span className="text-slate-400">
              {text.length}/{MAX}
            </span>
            <UIButton
              type="button"
              onClick={send}
              disabled={!text.trim() || sending}
              className="ml-auto h-8 rounded-lg bg-orange-600 px-5 text-xs font-semibold text-white hover:bg-orange-600/90"
            >
              {sending ? "Sending…" : "Send"} <ArrowRight className="!size-3.5" aria-hidden />
            </UIButton>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-center text-sm text-red-600">
            {error}
          </p>
        )}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <Clock className="size-3.5 text-orange-500" aria-hidden /> Verified Vastu experts typically respond
          within 24–48 hours.
        </p>
      </section>
    </div>
  )
}
