"use client"

import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from "react"

/** Dismiss a popover or menu when clicking or tapping outside `ref` or pressing Escape. */
export function useDismiss(ref: RefObject<HTMLElement | null>, enabled: boolean, onDismiss: () => void) {
  useEffect(() => {
    if (!enabled) return

    function onPointerDown(e: PointerEvent) {
      const el = ref.current
      if (el && e.target instanceof Node && !el.contains(e.target)) {
        onDismiss()
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss()
    }

    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [ref, enabled, onDismiss])
}

/** Progressive `<details>` dropdown that closes on outside click, Escape, or link click. */
export function DropdownDetails({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const close = useCallback(() => {
    if (ref.current?.open) ref.current.open = false
  }, [])

  useDismiss(ref, true, close)

  return (
    <details
      ref={ref}
      className={className}
      onClick={(e) => {
        if (e.target instanceof Element && e.target.closest("a")) close()
      }}
    >
      {children}
    </details>
  )
}
