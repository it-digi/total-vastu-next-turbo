"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { UIButton } from "@repo/ui/ui-button"
import { useOrder, type CompassSlot, type UploadedFile } from "./order-context"
import { isImage } from "./upload-utils"

const ACCEPT = "application/pdf,image/jpeg,image/png"

const COMPASS_SLOTS: { slot: CompassSlot; label: string }[] = [
  { slot: "entrance", label: "Entrance" },
  { slot: "center", label: "Center" },
  { slot: "lastWall", label: "Last Wall" },
]

function Thumb({ file, className }: { file: UploadedFile; className: string }) {
  return isImage(file.name) ? (
    <img alt="" src={file.url} className={`${className} object-cover`} />
  ) : (
    <span className={`${className} flex items-center justify-center bg-orange-100`}>
      <img alt="" src="/order/doc.svg" className="size-5" />
    </span>
  )
}

function useFilePicker(
  onFile: (file: File) => Promise<{ error?: string }>,
  onError: (msg: string | null) => void,
  accept = ACCEPT,
) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const input = (
    <input
      ref={ref}
      type="file"
      accept={accept}
      className="sr-only"
      tabIndex={-1}
      onChange={async (e) => {
        const picked = e.target.files?.[0]
        e.target.value = ""
        if (!picked || busy) return
        setBusy(true)
        onError(null)
        const { error } = await onFile(picked)
        onError(error ?? null)
        setBusy(false)
      }}
    />
  )
  return { input, busy, open: () => ref.current?.click() }
}

function FloorPlanUpload() {
  const { floorPlans, addFloorPlan, removeFloorPlan } = useOrder()
  const [error, setError] = useState<string | null>(null)
  const picker = useFilePicker(addFloorPlan, setError)

  return (
    <div className="flex flex-col gap-3">
      {floorPlans.length === 0 ? (
        <button
          type="button"
          onClick={picker.open}
          disabled={picker.busy}
          className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#ffeeb8] bg-[#fffef9] p-[38px] text-center disabled:opacity-60"
        >
          <span className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-orange-100">
            <img alt="" src="/order/doc.svg" className="size-7" />
          </span>
          <span className="pb-1 text-lg font-semibold leading-7 text-stone-900">{picker.busy ? "Uploading…" : "Upload Floor Plan"}</span>
          <span className="text-xs font-medium leading-4 tracking-[0.3px] text-stone-400">
            PDF, JPG or PNG (Max 10 MB)
          </span>
        </button>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {floorPlans.map((plan) => (
            <li
              key={plan.id}
              className="relative flex flex-col items-center gap-2 rounded-2xl border border-[rgba(221,221,221,0.4)] bg-[#fdfffd] px-4 py-8"
            >
              <Thumb file={plan} className="size-10 shrink-0 rounded-lg" />
              <div className="flex w-full min-w-0 flex-col items-center">
                <p className="text-base font-semibold leading-7 text-[#116400]">Upload Successful</p>
                <p className="w-full truncate text-center text-xs font-medium leading-4 tracking-[0.3px] text-stone-400 underline">
                  {plan.name}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Remove ${plan.name}`}
                onClick={() => void removeFloorPlan(plan)}
                className="absolute right-3 top-3 p-1"
              >
                <img alt="" src="/order/cross.svg" className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      {floorPlans.length > 0 && (
        <div className="flex">
          <UIButton
            type="button"
            variant="outline"
            onClick={picker.open}
            disabled={picker.busy}
            className="h-auto rounded-xl border-[#2b2b2b] bg-transparent px-[17px] py-[11px] text-base font-semibold text-[#2b2b2b] shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:bg-stone-100"
          >
            {picker.busy ? "Uploading…" : "Upload Another Plan"}
          </UIButton>
        </div>
      )}
      {picker.input}
    </div>
  )
}

function MiniStep({
  state,
  index,
  label,
}: {
  state: "done" | "active" | "pending"
  index: number
  label: string
}) {
  return (
    <div className="flex w-[57px] shrink-0 flex-col items-center gap-1">
      <div className="relative size-8">
        {state === "done" ? (
          <>
            <img alt="" src="/order/step-done.svg" className="absolute left-0 top-0 size-8" />
            <span className="absolute left-0 top-0 flex size-8 items-center justify-center pl-px">
              <img alt="" src="/order/step-check.svg" className="size-6" />
            </span>
          </>
        ) : (
          <>
            <img
              alt=""
              src={state === "active" ? "/order/step-circle-active.svg" : "/order/step-circle.svg"}
              className="absolute left-0 top-0 size-8"
            />
            <span
              className={`absolute inset-x-0 top-[7.5px] text-center font-inter text-[13px] font-medium ${
                state === "active" ? "text-orange-600" : "text-[#242e39]"
              }`}
            >
              {String(index).padStart(2, "0")}
            </span>
          </>
        )}
      </div>
      <span
        className={`whitespace-nowrap text-center font-inter text-xs ${
          state === "pending" ? "font-medium text-[#465668]" : "font-bold text-orange-600"
        }`}
      >
        {label}
      </span>
    </div>
  )
}

function MiniConnector({ done }: { done: boolean }) {
  return done ? (
    <span className="mt-[15px] h-0.5 flex-1 bg-orange-600" aria-hidden />
  ) : (
    <span className="mt-[15.5px] flex h-[3px] flex-1 gap-[3px] overflow-hidden" aria-hidden>
      {Array.from({ length: 30 }, (_, i) => (
        <img key={i} alt="" src="/order/dot.svg" className="size-[3px] shrink-0" />
      ))}
    </span>
  )
}

const COMPASS_ACCEPT = "image/jpeg,image/png,image/webp"

type CompassMode = "photo" | "manual"

const COMPASS_MODES: { mode: CompassMode; label: string }[] = [
  { mode: "photo", label: "Upload Photo" },
  { mode: "manual", label: "Enter Manually" },
]

function ManualDirectionForm({ slot, label }: { slot: CompassSlot; label: string }) {
  const { setCompass } = useOrder()
  const [value, setValue] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const res = await setCompass(slot, Number(value))
        setError(res.error ?? null)
        setBusy(false)
      }}
      className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[#ffeeb8] bg-[#fffef9] px-3 py-[22px]"
    >
      <label className="flex w-full flex-col items-center gap-2 text-xs font-semibold text-stone-900">
        {label} direction (0–360°)
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={360}
          step={1}
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-center text-sm"
        />
      </label>
      <UIButton
        type="submit"
        variant="outline"
        disabled={busy}
        aria-label={`Save ${label} direction`}
        className="h-auto w-full rounded-lg py-2 text-xs font-semibold"
      >
        {busy ? "Saving…" : "Save"}
      </UIButton>
      {error && (
        <span role="alert" className="px-1 text-center text-xs text-red-600">
          {error}
        </span>
      )}
    </form>
  )
}

function CompassSlotCard({ slot, label, mode }: { slot: CompassSlot; label: string; mode: CompassMode }) {
  const { compass, setCompass, clearCompass } = useOrder()
  const [error, setError] = useState<string | null>(null)
  const picker = useFilePicker((file) => setCompass(slot, file), setError, COMPASS_ACCEPT)
  const reading = compass[slot]

  return (
    <div className="flex">
      {reading ? (
        <div className="relative flex w-full flex-col items-center gap-2 rounded-2xl border border-[rgba(221,221,221,0.4)] bg-[#fdfffd] px-3 py-[22px]">
          <span className="flex size-9 items-center justify-center rounded-lg bg-orange-100">
            <img alt="" src="/order/step-check.svg" className="size-6" />
          </span>
          <div className="flex w-full flex-col items-center px-1">
            <p className="text-xs font-semibold leading-5 text-[#116400]">Direction Saved</p>
            <p className="text-sm font-bold text-stone-800">
              {reading.deg}° {reading.cardinal}
            </p>
            <p className="w-full truncate text-center text-xs font-medium leading-4 tracking-[0.3px] text-stone-400">
              {label}
            </p>
          </div>
          <button
            type="button"
            aria-label={`Remove ${label} direction`}
            onClick={() => void clearCompass(slot)}
            className="absolute right-2 top-2 p-0.5 hover:opacity-75"
          >
            <img alt="" src="/order/cross.svg" className="size-3" />
          </button>
        </div>
      ) : mode === "manual" ? (
        <ManualDirectionForm slot={slot} label={label} />
      ) : (
        <button
          type="button"
          onClick={picker.open}
          disabled={picker.busy}
          aria-label={`Upload ${label} compass direction`}
          className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[#ffeeb8] bg-[#fffef9] px-[20px] py-[26px] disabled:opacity-60"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-orange-100 text-[32px] font-medium leading-none text-[#e05915]">
            +
          </span>
          <span className="flex flex-col items-center text-xs">
            <span className="whitespace-nowrap font-semibold leading-7 text-stone-900">
              {picker.busy ? "Reading direction…" : "Upload Compass Direction"}
            </span>
            <span className="w-[125px] text-center font-medium leading-4 tracking-[0.3px] text-stone-400">
              JPG or PNG (Max 10 MB)
            </span>
          </span>
          {error && (
            <span role="alert" className="text-xs text-red-600 text-center px-1">
              {error}
            </span>
          )}
        </button>
      )}
      {picker.input}
    </div>
  )
}

export function FloorPlanStep() {
  const router = useRouter()
  const { floorPlans, compass, orderId, ready } = useOrder()
  const [mode, setMode] = useState<CompassMode>("photo")
  const doneCount = COMPASS_SLOTS.filter(({ slot }) => compass[slot]).length
  const complete = floorPlans.length > 0 && doneCount === COMPASS_SLOTS.length
  const nextSlot = COMPASS_SLOTS.find(({ slot }) => !compass[slot])

  useEffect(() => {
    // Deep-linking here without saved property details: send them back a step.
    if (ready && !orderId) router.replace("/order/property-details")
  }, [ready, orderId, router])

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-7 lg:pt-1">
      <div className="flex flex-col gap-2 pt-1">
        <h1 className="text-2xl font-semibold leading-9 tracking-[-0.75px] text-stone-900">
          Upload floor plan
        </h1>
        <p className="text-base leading-6 text-stone-500">Upload a clear floor plan of your property.</p>
      </div>

      <FloorPlanUpload />

      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold leading-8 tracking-[-0.6px] text-slate-900">Compass details</h2>
        <p className="text-sm leading-5 text-slate-500">
          Upload compass screenshots of your property, or enter the directions yourself.
        </p>
      </div>

      <div role="group" aria-label="How to provide directions" className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
        {COMPASS_MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            aria-pressed={mode === m.mode}
            onClick={() => setMode(m.mode)}
            className={`rounded-lg py-2 text-sm font-semibold ${mode === m.mode ? "bg-white text-orange-600 shadow-sm" : "text-stone-500"}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center gap-2">
        <div className="flex w-full max-w-[440px] items-start justify-between">
          {COMPASS_SLOTS.map(({ slot, label }, i) => {
            const state = compass[slot] ? "done" : nextSlot?.slot === slot ? "active" : "pending"
            return (
              <div key={slot} className="contents">
                {i > 0 && <MiniConnector done={Boolean(compass[COMPASS_SLOTS[i - 1]!.slot])} />}
                <MiniStep state={state} index={i + 1} label={label} />
              </div>
            )
          })}
        </div>

        <div className="grid w-full gap-2 sm:grid-cols-3">
          {COMPASS_SLOTS.map(({ slot, label }) => (
            <CompassSlotCard key={slot} slot={slot} label={label} mode={mode} />
          ))}
        </div>

        <UIButton
          type="button"
          disabled={!complete}
          onClick={() => router.push("/order/review")}
          className="h-12 w-full rounded-xl bg-orange-600 text-base font-bold text-white hover:bg-orange-600/90 disabled:bg-[#828189] disabled:opacity-100"
        >
          {complete || !nextSlot
            ? "Continue to Review & Payment"
            : `Proceed to ${nextSlot.label} Location & Compass`}
        </UIButton>
      </div>
    </div>
  )
}
