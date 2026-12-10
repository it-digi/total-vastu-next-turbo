"use client"

import { useActionState, useEffect, useRef } from "react"
import { Plus } from "lucide-react"
import { addBlockedDate, addTimeSlot, type ScheduleState } from "../../app/(portal)/schedule/actions"

const field = "h-10 rounded-lg border border-[#ebe5df] bg-white px-3 text-sm outline-none focus:border-orange-600"

function useReset(state: ScheduleState) {
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state.ok) ref.current?.reset()
  }, [state])
  return ref
}

export function AddTimeSlotForm({ date }: { date: string }) {
  const [state, action, pending] = useActionState<ScheduleState, FormData>(addTimeSlot, {})
  const ref = useReset(state)
  return (
    <form ref={ref} action={action} className="mt-4 flex flex-wrap items-center gap-2">
      <input type="hidden" name="date" value={date} />
      <input type="time" name="time" required aria-label="New slot start time" className={field} />
      <button type="submit" disabled={pending} className="inline-flex h-10 items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-3 text-sm font-medium text-orange-600 disabled:opacity-60">
        <Plus className="size-3.5" aria-hidden /> Add Time Slot
      </button>
      {state.error && (
        <p role="alert" className="w-full text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  )
}

export function AddBlockedDateForm({ date }: { date: string }) {
  const [state, action, pending] = useActionState<ScheduleState, FormData>(addBlockedDate, {})
  const ref = useReset(state)
  return (
    <form ref={ref} action={action} className="mt-4 flex flex-col gap-2">
      <input type="date" name="date" required defaultValue={date} aria-label="Date to block" className={field} />
      <input type="text" name="reason" maxLength={120} placeholder="Reason (optional)" aria-label="Reason" className={field} />
      <button type="submit" disabled={pending} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#ebe5df] text-sm font-medium disabled:opacity-60">
        <Plus className="size-4" aria-hidden /> Add Blocked Date
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  )
}
