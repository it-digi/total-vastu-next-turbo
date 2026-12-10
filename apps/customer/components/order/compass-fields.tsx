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

type Upload = (slot: CompassSlot, file: File) => Promise<{ error?: string }>
type Errors = Partial<Record<CompassSlot, string>>

function ManualDirectionInput({ label, value, error, onChange }: { label: string; value: string; error?: string; onChange: (value: string) => void }) {
  return (
    <div className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[#ffeeb8] bg-[#fffef9] px-3 py-[22px]">
      <label className="flex w-full flex-col items-center gap-2 text-xs font-semibold text-stone-900">
        {label} direction (0–360°)
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={360}
          step={1}
          value={value}
          // `max` only complains on submit: refuse the keystroke so more than 360 can't be entered at all
          onKeyDown={(e) => ["-", "+", "e", "E"].includes(e.key) && e.preventDefault()}
          onChange={(e) => Number(e.target.value) <= 360 && onChange(e.target.value)}
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-center text-base"
        />
      </label>
      {error && (
        <span role="alert" className="px-1 text-center text-xs text-red-600">
          {error}
        </span>
      )}
    </div>
  )
}

function CompassSlotCard({
  slot,
  label,
  mode,
  reading,
  unsaved,
  saveError,
  typed,
  onType,
  onUpload,
  onClear,
}: {
  slot: CompassSlot
  label: string
  mode: CompassMode
  reading: CompassReading | null
  unsaved?: boolean
  saveError?: string
  typed: string
  onType: (value: string) => void
  onUpload: Upload
  onClear?: (slot: CompassSlot) => Promise<void>
}) {
  const [error, setError] = useState<string | null>(null)
  const picker = useFilePicker((file) => onUpload(slot, file), setError, COMPASS_ACCEPT)

  return (
    <div className="flex">
      {reading ? (
        <div className="relative flex w-full flex-col items-center gap-2 rounded-2xl border border-[rgba(221,221,221,0.4)] bg-[#fdfffd] px-3 py-[22px]">
          <span className="flex size-9 items-center justify-center rounded-lg bg-orange-100">
            <img alt="" src="/order/step-check.svg" className="size-6" />
          </span>
          <div className="flex w-full flex-col items-center px-1">
            <p className={`text-xs font-semibold leading-5 ${unsaved ? "text-amber-700" : "text-[#116400]"}`}>
              {unsaved ? "Not saved yet" : "Direction Saved"}
            </p>
            <p className="text-sm font-bold text-stone-800">
              {reading.deg}° {reading.cardinal}
            </p>
            <p className="w-full truncate text-center text-xs font-medium leading-4 tracking-[0.3px] text-stone-400">
              {label}
            </p>
            {saveError && (
              <span role="alert" className="text-center text-xs text-red-600">
                {saveError}
              </span>
            )}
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
        <ManualDirectionInput label={label} value={typed} error={saveError} onChange={onType} />
      ) : (
        <button
          type="button"
          onClick={picker.open}
          disabled={picker.busy}
          aria-label={`Upload ${label} compass direction`}
          className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[#ffeeb8] bg-[#fffef9] px-[20px] py-[26px] disabled:opacity-60"
        >
          <span className="relative flex size-9 items-center justify-center rounded-lg bg-orange-100">
            <span className="absolute h-[3px] w-4 rounded-full bg-[#e05915]" />
            <span className="absolute h-4 w-[3px] rounded-full bg-[#e05915]" />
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
  mode,
  unsaved,
  onUpload,
  onSubmit,
  onClear,
}: {
  readings: Record<CompassSlot, CompassReading | null>
  mode: CompassMode
  /** after payment: the readings not stored yet. Only these can still be removed */
  unsaved?: CompassSlot[]
  onUpload: Upload
  /** one save for every typed direction (and any unsaved reading); resolves to the failures */
  onSubmit: (typed: [CompassSlot, number][]) => Promise<Errors>
  onClear?: (slot: CompassSlot) => Promise<void>
}) {
  const [values, setValues] = useState<Partial<Record<CompassSlot, string>>>({})
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  const open = mode === "manual" ? COMPASS_SLOTS.filter(({ slot }) => !readings[slot]) : []
  const typed = open.flatMap(({ slot }): [CompassSlot, number][] => (values[slot] ? [[slot, Number(values[slot])]] : []))

  return (
    <form
      className="flex w-full flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const failed = await onSubmit(typed)
        setErrors(failed)
        setValues((v) => Object.fromEntries(Object.entries(v).filter(([slot]) => failed[slot as CompassSlot])))
        setBusy(false)
      }}
    >
      <div className="grid w-full gap-2 sm:grid-cols-3">
        {COMPASS_SLOTS.map(({ slot, label }) => (
          <CompassSlotCard
            key={slot}
            slot={slot}
            label={label}
            mode={mode}
            reading={readings[slot]}
            unsaved={unsaved?.includes(slot)}
            saveError={errors[slot]}
            typed={values[slot] ?? ""}
            onType={(value) => setValues((v) => ({ ...v, [slot]: value }))}
            onUpload={onUpload}
            onClear={!unsaved || unsaved.includes(slot) ? onClear : undefined}
          />
        ))}
      </div>
      {(open.length > 0 || Boolean(unsaved?.length)) && (
        <UIButton
          type="submit"
          variant="outline"
          disabled={busy || (!typed.length && !unsaved?.length)}
          className="h-12 w-full rounded-xl border-orange-600 bg-white text-sm font-semibold text-orange-600"
        >
          {busy ? "Saving…" : "Save directions"}
        </UIButton>
      )}
    </form>
  )
}
