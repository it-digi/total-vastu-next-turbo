"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { saveOrderDetails } from "../../app/order/actions"
import { DEFAULT_CITY, type PropertyType } from "../../lib/data"
import { createClient } from "../../lib/supabase/client"
import { EXTENSION, validateFile } from "./upload-utils"

export type UploadedFile = { id: string; name: string; size: number; url: string; path: string }

export type CompassSlot = "entrance" | "center" | "lastWall"

type FileKind = "floor_plan" | "compass_entrance" | "compass_center" | "compass_last_wall"
const COMPASS_KIND: Record<CompassSlot, FileKind> = {
  entrance: "compass_entrance",
  center: "compass_center",
  lastWall: "compass_last_wall",
}
const KIND_TO_SLOT: Partial<Record<FileKind, CompassSlot>> = {
  compass_entrance: "entrance",
  compass_center: "center",
  compass_last_wall: "lastWall",
}

type OrderState = {
  orderId: string | null
  propertyType: PropertyType
  propertyName: string
  city: string
  floorPlans: UploadedFile[]
  compass: Record<CompassSlot, UploadedFile | null>
}

type OrderContextValue = OrderState & {
  /** false until the customer's in-progress order has been loaded from the database */
  ready: boolean
  update: (patch: Partial<Pick<OrderState, "propertyType" | "propertyName" | "city">>) => void
  /** Persist type/name/city (creates the draft on first call). */
  saveDetails: (patch?: Partial<Pick<OrderState, "propertyType" | "propertyName" | "city">>) => Promise<{ error?: string }>
  addFloorPlan: (file: File) => Promise<{ error?: string }>
  setCompass: (slot: CompassSlot, file: File) => Promise<{ error?: string }>
  removeFloorPlan: (file: UploadedFile) => Promise<void>
  clearCompass: (slot: CompassSlot) => Promise<void>
  reset: () => void
}

const INITIAL: OrderState = {
  orderId: null,
  propertyType: "residential",
  propertyName: "",
  city: DEFAULT_CITY,
  floorPlans: [],
  compass: { entrance: null, center: null, lastWall: null },
}

const OrderContext = createContext<OrderContextValue | null>(null)

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<OrderState>(INITIAL)
  const [ready, setReady] = useState(false)
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  // Resume the customer's draft (or unpaid) order from the database. Files stay private; we render
  // them through short-lived signed URLs.
  useEffect(() => {
    let cancelled = false
    const supabase = createClient()
    ;(async () => {
      try {
        const { data: order } = await supabase
          .from("orders")
          .select("id, properties(property_type, name, city), order_files(id, kind, storage_path, file_name, size_bytes, created_at)")
          .in("status", ["draft", "awaiting_payment"])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
        if (cancelled || !order) return

        const rows = [...order.order_files].sort((a, b) => a.created_at.localeCompare(b.created_at))
        const { data: signed } = await supabase.storage
          .from("order-files")
          .createSignedUrls(rows.map((r) => r.storage_path), 3600)
        const urlFor = (path: string) => signed?.find((s) => s.path === path)?.signedUrl ?? ""
        const toFile = (r: (typeof rows)[number]): UploadedFile => ({
          id: r.id,
          name: r.file_name,
          size: r.size_bytes,
          path: r.storage_path,
          url: urlFor(r.storage_path),
        })

        const compass = { ...INITIAL.compass }
        const floorPlans: UploadedFile[] = []
        for (const r of rows) {
          const slot = KIND_TO_SLOT[r.kind as FileKind]
          if (slot) compass[slot] = toFile(r)
          else floorPlans.push(toFile(r))
        }
        if (cancelled) return
        setState({
          orderId: order.id,
          propertyType: order.properties?.property_type ?? INITIAL.propertyType,
          propertyName: order.properties?.name ?? "",
          city: order.properties?.city ?? INITIAL.city,
          floorPlans,
          compass,
        })
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const update = useCallback<OrderContextValue["update"]>((patch) => setState((s) => ({ ...s, ...patch })), [])

  const saveDetails = useCallback<OrderContextValue["saveDetails"]>(async (patch) => {
    const merged = { ...stateRef.current, ...patch }
    const res = await saveOrderDetails({
      propertyType: merged.propertyType,
      propertyName: merged.propertyName,
      city: merged.city,
    })
    if (res.error || !res.orderId) return { error: res.error ?? "Couldn't save your details." }
    setState((s) => ({ ...s, ...patch, orderId: res.orderId! }))
    return {}
  }, [])

  /** Upload to private storage under <user>/<order>/ then record the row; roll back the object on failure. */
  const upload = useCallback(async (kind: FileKind, file: File): Promise<{ error?: string; uploaded?: UploadedFile }> => {
    const invalid = validateFile(file)
    if (invalid) return { error: invalid }
    const orderId = stateRef.current.orderId
    if (!orderId) return { error: "Please save your property details first." }

    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()
    const userId = userData.user?.id
    if (!userId) return { error: "Your session expired. Please sign in again." }

    const path = `${userId}/${orderId}/${kind}-${crypto.randomUUID()}.${EXTENSION[file.type]}`
    const up = await supabase.storage.from("order-files").upload(path, file, { contentType: file.type, upsert: false })
    if (up.error) return { error: "Upload failed. Please try again." }

    const { data, error } = await supabase
      .from("order_files")
      .insert({ order_id: orderId, kind, storage_path: path, file_name: file.name.slice(0, 255), mime_type: file.type, size_bytes: file.size })
      .select("id")
      .single()
    if (error || !data) {
      await supabase.storage.from("order-files").remove([path])
      return { error: error?.message.includes("floor_plan_limit") ? "You can upload up to 5 floor plans." : "Upload failed. Please try again." }
    }
    return { uploaded: { id: data.id, name: file.name, size: file.size, path, url: URL.createObjectURL(file) } }
  }, [])

  const remove = useCallback(async (f: UploadedFile) => {
    const supabase = createClient()
    const { error } = await supabase.from("order_files").delete().eq("id", f.id)
    if (!error) await supabase.storage.from("order-files").remove([f.path])
    return !error
  }, [])

  const addFloorPlan = useCallback<OrderContextValue["addFloorPlan"]>(
    async (file) => {
      const { error, uploaded } = await upload("floor_plan", file)
      if (uploaded) setState((s) => ({ ...s, floorPlans: [...s.floorPlans, uploaded] }))
      return { error }
    },
    [upload],
  )

  const clearCompass = useCallback<OrderContextValue["clearCompass"]>(
    async (slot) => {
      const current = stateRef.current.compass[slot]
      if (current && (await remove(current))) setState((s) => ({ ...s, compass: { ...s.compass, [slot]: null } }))
    },
    [remove],
  )

  const setCompass = useCallback<OrderContextValue["setCompass"]>(
    async (slot, file) => {
      await clearCompass(slot) // one photo per slot (enforced by a unique index)
      const { error, uploaded } = await upload(COMPASS_KIND[slot], file)
      if (uploaded) setState((s) => ({ ...s, compass: { ...s.compass, [slot]: uploaded } }))
      return { error }
    },
    [clearCompass, upload],
  )

  const removeFloorPlan = useCallback<OrderContextValue["removeFloorPlan"]>(
    async (file) => {
      if (await remove(file)) setState((s) => ({ ...s, floorPlans: s.floorPlans.filter((p) => p.id !== file.id) }))
    },
    [remove],
  )

  const reset = useCallback(() => setState(INITIAL), [])

  const value = useMemo(
    () => ({ ...state, ready, update, saveDetails, addFloorPlan, setCompass, removeFloorPlan, clearCompass, reset }),
    [state, ready, update, saveDetails, addFloorPlan, setCompass, removeFloorPlan, clearCompass, reset],
  )
  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>
}

export function useOrder() {
  const ctx = useContext(OrderContext)
  if (!ctx) throw new Error("useOrder must be used inside OrderProvider")
  return ctx
}
