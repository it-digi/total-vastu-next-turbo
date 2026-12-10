"use client"

import { useEffect, useRef, useState } from "react"
import { propertiesSolved } from "./properties-solved"

/** How far below today's number the count-up starts. */
const RUN_UP = 24
const DURATION_MS = 1400

/**
 * "714 properties solved", growing by one a day. The server renders today's number (so search engines and visitors
 * without JavaScript see it); in the browser it recounts for today's date and rolls up to it once, for a lively feel.
 */
export function LiveCount({ initial }: { initial: number }) {
  const [shown, setShown] = useState(initial)
  const [done, setDone] = useState(false)
  const frame = useRef(0)

  useEffect(() => {
    const target = propertiesSolved()
    // Visitors who prefer reduced motion get today's number in one step.
    const duration = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : DURATION_MS
    const from = target - RUN_UP
    const start = performance.now()
    const tick = (t: number) => {
      const p = duration ? Math.min(1, (t - start) / duration) : 1
      const eased = 1 - Math.pow(1 - p, 3)
      setShown(Math.round(from + (target - from) * eased))
      if (p < 1) frame.current = requestAnimationFrame(tick)
      else setDone(true)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [])

  return (
    <strong className={`live-count${done ? " live-count--done" : ""}`} data-count={shown}>
      {shown.toLocaleString("en-IN")}
    </strong>
  )
}
