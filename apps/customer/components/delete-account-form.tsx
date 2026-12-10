"use client"

import { useActionState } from "react"
import { deleteAccount } from "../app/account/actions"

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccount, undefined)
  return (
    <form action={action} className="mt-5 flex flex-col gap-3">
      <label className="text-sm font-medium text-slate-900" htmlFor="confirm">
        Type DELETE to confirm
      </label>
      <input
        id="confirm"
        name="confirm"
        autoComplete="off"
        className="h-11 rounded-xl border border-slate-200 px-3 text-base outline-none focus:border-red-400"
      />
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-xl bg-red-600 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  )
}
