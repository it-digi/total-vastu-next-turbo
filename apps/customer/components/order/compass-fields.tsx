"use client"

import { useRef, useState } from "react"
import { UIButton } from "@repo/ui/ui-button"
import type { CompassReading, CompassSlot } from "./order-context"

export const COMPASS_SLOTS: { slot: CompassSlot; label: string }[] = [
  { slot: "entrance", label: "Entrance" },
  { slot: "center", label: "Center" },
  { slot: "lastWall", label: "Last Wall" },
]

export function useFilePicker(
  onFile: (file: File) => Promise<{ error?: string }>,
  onError: (msg: string | null) => void,
  accept: string,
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

const COMPASS_ACCEPT = "image/jpeg,image/png,image/webp"

export type CompassMode = "photo" | "manual"

const COMPASS_MODES: { mode: CompassMode; label: string }[] = [
  { mode: "photo", label: "Upload Photo" },
  { mode: "manual", label: "Enter Manually" },
]

type Save = (slot: CompassSlot, input: File | number) => Promise<{ error?: string }>

function ManualDirectionForm({ slot, label, onSave }: { slot: CompassSlot; label: string; onSave: Save }) {
  const [value, setValue] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const res = await onSave(slot, Number(value))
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
          // `max` only complains on submit: refuse the keystroke so more than 360 can't be entered at all
          onKeyDown={(e) => ["-", "+", "e", "E"].includes(e.key) && e.preventDefault()}
          onChange={(e) => Number(e.target.value) <= 360 && setValue(e.target.value)}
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

function CompassSlotCard({
  slot,
  label,
  mode,
  reading,
  onSave,
  onClear,
}: {
  slot: CompassSlot
  label: string
  mode: CompassMode
  reading: CompassReading | null
  onSave: Save
  /** omitted once the order is paid: a saved direction is then final */
  onClear?: (slot: CompassSlot) => Promise<void>
}) {
  const [error, setError] = useState<string | null>(null)
  const picker = useFilePicker((file) => onSave(slot, file), setError, COMPASS_ACCEPT)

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
          {onClear && (
            <button
              type="button"
              aria-label={`Remove ${label} direction`}
              onClick={() => void onClear(slot)}
              className="absolute right-2 top-2 p-0.5 hover:opacity-75"
            >
              <img alt="" src="/order/cross.svg" className="size-3" />
            </button>
          )}
        </div>
      ) : mode === "manual" ? (
        <ManualDirectionForm slot={slot} label={label} onSave={onSave} />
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

export function CompassModeToggle({ mode, onChange }: { mode: CompassMode; onChange: (mode: CompassMode) => void }) {
  return (
    <div role="group" aria-label="How to provide directions" className="grid w-full grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
      {COMPASS_MODES.map((m) => (
        <button
          key={m.mode}
          type="button"
          aria-pressed={mode === m.mode}
          onClick={() => onChange(m.mode)}
          className={`rounded-lg py-2 text-sm font-semibold ${mode === m.mode ? "bg-white text-orange-600 shadow-sm" : "text-stone-500"}`}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}

export function CompassCards({
  readings,
  ...props
}: {
  readings: Record<CompassSlot, CompassReading | null>
  mode: CompassMode
  onSave: Save
  onClear?: (slot: CompassSlot) => Promise<void>
}) {
  return (
    <div className="grid w-full gap-2 sm:grid-cols-3">
      {COMPASS_SLOTS.map(({ slot, label }) => (
        <CompassSlotCard key={slot} slot={slot} label={label} reading={readings[slot]} {...props} />
      ))}
    </div>
  )
}
