"use client"

import { useActionState, useEffect, useRef } from "react"
import { ArrowRight, Paperclip } from "lucide-react"
import { sendReply, type ReplyState } from "../../app/(portal)/messages/actions"

export function ReplyForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState<ReplyState, FormData>(sendReply, {})
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state.ok) form.current?.reset()
  }, [state])

  return (
    <form ref={form} action={action} className="rounded-2xl border border-[#ebe5df] bg-white p-4">
      <input type="hidden" name="orderId" value={orderId} />
      <textarea
        name="body"
        required
        maxLength={4000}
        rows={3}
        aria-label="Your response"
        placeholder="Type your response"
        className="w-full resize-none text-[15px] outline-none placeholder:text-slate-400"
      />
      {state.error && (
        <p role="alert" className="mb-2 text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div className="flex items-center justify-between border-t border-[#ebe5df] pt-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
          <Paperclip className="size-4" aria-hidden />
          <span>Attach Media</span>
          <input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="max-w-[160px] text-xs" />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-600/90 disabled:opacity-60"
        >
          {pending ? "Sending…" : "Send"} <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </form>
  )
}
