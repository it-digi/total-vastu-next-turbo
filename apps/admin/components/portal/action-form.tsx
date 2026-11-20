"use client"

import { useActionState, type ReactNode } from "react"
import type { ActionResult } from "../../app/(portal)/actions"

/** A form bound to a server action that answers { ok, message | error }, shown under the fields. */
export function ActionForm({
  action,
  children,
  className = "",
}: {
  action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>
  children: ReactNode
  className?: string
}) {
  const [state, formAction, pending] = useActionState(action, null)
  return (
    <form action={formAction} className={className} aria-busy={pending}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      {state && (
        <p role="status" className={`mt-2 text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.ok ? state.message : state.error}
        </p>
      )}
    </form>
  )
}
