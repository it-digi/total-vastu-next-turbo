"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"

export type UploadedFile = { name: string; size: number; url: string }

export type CompassSlot = "entrance" | "center" | "lastWall"

type OrderState = {
  propertyType: "residential" | "industrial"
  propertyName: string
  city: string
  floorPlans: UploadedFile[]
  compass: Record<CompassSlot, UploadedFile | null>
}

type OrderContextValue = OrderState & {
  update: (patch: Partial<OrderState>) => void
  reset: () => void
}

const STORAGE_KEY = "total-vastu:order"

const INITIAL: OrderState = {
  propertyType: "residential",
  propertyName: "",
  city: "Mohali",
  floorPlans: [],
  compass: { entrance: null, center: null, lastWall: null },
}

const OrderContext = createContext<OrderContextValue | null>(null)

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<OrderState>(INITIAL)

  // Only plain fields survive a reload; uploaded files live in memory.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY)
      if (saved) setState((s) => ({ ...s, ...JSON.parse(saved) }))
    } catch {}
  }, [])

  useEffect(() => {
    try {
      const { propertyType, propertyName, city } = state
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ propertyType, propertyName, city }))
    } catch {}
  }, [state.propertyType, state.propertyName, state.city]) // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((patch: Partial<OrderState>) => setState((s) => ({ ...s, ...patch })), [])
  const reset = useCallback(() => setState(INITIAL), [])

  const value = useMemo(() => ({ ...state, update, reset }), [state, update, reset])
  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>
}

export function useOrder() {
  const ctx = useContext(OrderContext)
  if (!ctx) throw new Error("useOrder must be used inside OrderProvider")
  return ctx
}

/** Like useOrder, but returns null outside the order flow (e.g. consultation pages). */
export function useOrderOptional() {
  return useContext(OrderContext)
}
