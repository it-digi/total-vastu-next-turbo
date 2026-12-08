"use client"

import { useState } from "react"
import { CompassCards, CompassModeToggle, type CompassMode } from "./compass-fields"
import type { CompassReading, CompassSlot } from "./order-context"
import { readCompass, storeCompass } from "./save-compass"

type Readings = Partial<Record<CompassSlot, CompassReading>>

/** After payment a direction is final, so photos are only read here: "Save directions" stores everything. */
export function AddCompass({ orderId, initial }: { orderId: string; initial: Record<CompassSlot, CompassReading | null> }) {
  const [mode, setMode] = useState<CompassMode>("photo")
  const [saved, setSaved] = useState(initial)
  const [pending, setPending] = useState<Readings>({})

  const drop = (slot: CompassSlot) => setPending(({ [slot]: _, ...rest }) => rest)

  return (
    <div className="flex flex-col gap-4">
      <CompassModeToggle mode={mode} onChange={setMode} />
      <CompassCards
        readings={{ ...saved, ...pending }}
        mode={mode}
        unsaved={Object.keys(pending) as CompassSlot[]}
        onClear={async (slot) => drop(slot)}
        onUpload={async (slot, file) => {
          const { reading, error } = await readCompass(file)
          if (reading) setPending((p) => ({ ...p, [slot]: reading }))
          return { error }
        }}
        onSubmit={async (typed) => {
          const readings: Readings = { ...pending }
          const errors: Partial<Record<CompassSlot, string>> = {}
          for (const [slot, deg] of typed) {
            const { reading, error } = await readCompass(deg)
            if (reading) readings[slot] = reading
            else errors[slot] = error
          }
          for (const [slot, reading] of Object.entries(readings) as [CompassSlot, CompassReading][]) {
            const { error } = await storeCompass(orderId, slot, reading)
            if (error) errors[slot] = error
            else {
              setSaved((s) => ({ ...s, [slot]: reading }))
              drop(slot)
            }
          }
          return errors
        }}
      />
    </div>
  )
}
