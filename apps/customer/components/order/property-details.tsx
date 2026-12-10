"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { UIButton } from "@repo/ui/ui-button"
import { saveCustomerName } from "../../app/order/actions"
import { CITIES, DEFAULT_CITY } from "../../lib/data"
import { useOrder } from "./order-context"

const FIELD_LABEL = "text-xs font-semibold uppercase leading-4 tracking-[0.6px] text-slate-700"
const FIELD_BOX =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base text-slate-800 shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-600/20 lg:px-[17px]"

// The saved draft loads asynchronously; remount the form once it is ready so its fields start from it.
export function PropertyDetailsStep({ initialName }: { initialName: string }) {
  const { ready } = useOrder()
  return <PropertyDetailsForm key={ready ? "ready" : "loading"} initialName={initialName} />
}

function PropertyDetailsForm({ initialName }: { initialName: string }) {
  const router = useRouter()
  const order = useOrder()
  const [customerName, setCustomerName] = useState(initialName)
  const [name, setName] = useState(order.propertyName)
  const [city, setCity] = useState(order.propertyName ? order.city : order.city || DEFAULT_CITY)
  const [mapsUrl, setMapsUrl] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    let { error } = await saveCustomerName(customerName)
    if (!error) ({ error } = await order.saveDetails({ propertyName: name.trim(), city, mapsUrl: mapsUrl.trim() || undefined }))
    if (error) {
      setError(error)
      setSaving(false)
      return
    }
    router.push("/order/floor-plan")
  }

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-4 lg:gap-[23.5px] lg:pt-1">
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-5 rounded-2xl border border-[#e7e5e4] bg-white p-5 lg:gap-7 lg:border-[rgba(231,229,228,0.9)] lg:p-[37px] lg:shadow-[0_4px_24px_-6px_rgba(0,0,0,0.05)]"
      >
        <div className="flex flex-col gap-1">
          <h1 className="text-base font-semibold leading-[30px] text-slate-900 lg:text-2xl lg:leading-8 lg:tracking-[-0.6px]">
            Property details
          </h1>
          <p className="text-sm leading-5 text-slate-500">Tell us about your property.</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="customer-name" className={FIELD_LABEL}>
            Your name
          </label>
          <input
            id="customer-name"
            required
            maxLength={120}
            autoComplete="name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Full name"
            className={`${FIELD_BOX} placeholder:text-slate-400`}
          />
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:gap-3">
          <div className="flex flex-col gap-1.5 lg:flex-1">
            <label htmlFor="property-name" className={FIELD_LABEL}>
              Property name
            </label>
            <input
              id="property-name"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My Home"
              className={`${FIELD_BOX} placeholder:text-slate-400`}
            />
          </div>
          <div className="flex flex-col gap-1.5 lg:flex-1">
            <label htmlFor="city" className={FIELD_LABEL}>
              Select city
            </label>
            <div className="relative">
              <select
                id="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={`${FIELD_BOX} appearance-none pr-10 font-medium`}
              >
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <img
                alt=""
                src="/order/chevron-down.svg"
                className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 lg:hidden"
              />
              <img
                alt=""
                src="/order/chevron-right.svg"
                className="pointer-events-none absolute right-[17px] top-1/2 hidden size-4 -translate-y-1/2 lg:block"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="maps-url" className={FIELD_LABEL}>
            Google Maps link (optional)
          </label>
          <input
            id="maps-url"
            type="url"
            maxLength={2048}
            value={mapsUrl}
            onChange={(e) => setMapsUrl(e.target.value)}
            placeholder="https://maps.app.goo.gl/…"
            aria-describedby="maps-url-hint"
            className={`${FIELD_BOX} placeholder:text-slate-400`}
          />
          <p id="maps-url-hint" className="text-xs leading-4 text-slate-500">
            In Google Maps, open your property, tap Share and paste the link here.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <UIButton
          type="submit"
          disabled={saving || !order.ready}
          className="h-10 w-full gap-2 rounded-xl bg-orange-600 p-4 text-base font-semibold text-white hover:bg-orange-600/90 lg:h-12 lg:px-6"
        >
          {saving ? "Saving…" : "Continue"}
          <img alt="" src="/order/m-arrow-right.svg" className="!size-4 lg:hidden" />
          <img alt="" src="/order/arrow-right.svg" className="!size-4 hidden lg:block" />
        </UIButton>
      </form>

      <p className="flex items-center justify-center gap-1.5 text-xs leading-4 text-slate-400">
        <img alt="" src="/order/lock.svg" className="size-3 shrink-0 self-start lg:hidden" />
        <span className="hidden text-black lg:inline" aria-hidden>
          🔒
        </span>
        <span className="text-center">
          Your property details are kept completely private and confidential
        </span>
      </p>
    </div>
  )
}
