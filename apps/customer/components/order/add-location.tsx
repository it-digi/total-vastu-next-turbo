"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { UIButton } from "@repo/ui/ui-button"
import { saveLocation } from "../../app/order/actions"

export function AddLocation({ orderId }: { orderId: string }) {
  const router = useRouter()
  const [mapsUrl, setMapsUrl] = useState("")
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const { error } = await saveLocation(orderId, mapsUrl)
          setError(error)
          if (!error) router.push(`/order/submitted?order=${orderId}`)
        })
      }}
    >
      <label htmlFor="maps-url" className="text-sm font-medium text-slate-700">
        Google Maps link
      </label>
      <input
        id="maps-url"
        type="url"
        required
        maxLength={2048}
        value={mapsUrl}
        onChange={(e) => setMapsUrl(e.target.value)}
        placeholder="https://maps.app.goo.gl/…"
        aria-describedby="maps-url-hint"
        className="h-12 rounded-xl border border-[#ebe5df] bg-white px-4 text-base text-slate-900 placeholder:text-slate-400"
      />
      <p id="maps-url-hint" className="text-xs leading-4 text-slate-500">
        In Google Maps, open your property, tap Share and paste the link here.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <UIButton type="submit" disabled={pending} className="h-12 rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-600/90">
        {pending ? "Saving…" : "Save location"}
      </UIButton>
    </form>
  )
}
