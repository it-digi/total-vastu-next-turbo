"use client"

import { useState } from "react"
import { CompassCards, CompassModeToggle, type CompassMode } from "./compass-fields"
import type { CompassReading, CompassSlot } from "./order-context"
import { saveCompass } from "./save-compass"

export function AddCompass({ orderId, initial }: { orderId: string; initial: Record<CompassSlot, CompassReading | null> }) {
  const [mode, setMode] = useState<CompassMode>("photo")
  const [readings, setReadings] = useState(initial)

  return (
    <div className="flex flex-col gap-4">
      <CompassModeToggle mode={mode} onChange={setMode} />
      <CompassCards
        readings={readings}
        mode={mode}
        onSave={async (slot, input) => {
          const { reading, error } = await saveCompass(orderId, slot, input, (r) =>
            window.confirm(`Save ${r.deg}° ${r.cardinal}? You can't change it afterwards.`),
          )
          if (reading) setReadings((s) => ({ ...s, [slot]: reading }))
          return { error }
        }}
      />
    </div>
  )
}
