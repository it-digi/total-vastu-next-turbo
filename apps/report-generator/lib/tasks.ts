import type { Database } from "@repo/db/types"

export type OrderStatus = Database["public"]["Enums"]["order_status"]

/** Where a task sits for the report generator. */
export type Stage = "available" | "preparing" | "done"

export const stageOf = (status: OrderStatus, mine: boolean): Stage =>
  !mine ? "available" : status === "delivered" ? "done" : "preparing"

export const STATUS_LABEL: Partial<Record<OrderStatus, string>> = {
  paid: "Ready to start",
  data_verification: "Verifying data",
  report_preparation: "Preparing report",
  delivered: "Delivered",
}

/** Statuses in which the generator may edit the workspace (mirrors save_report_workspace in SQL). */
export const isEditable = (status: OrderStatus) => status === "data_verification" || status === "report_preparation"

export type TaskSummary = {
  id: string
  orderNumber: string
  status: OrderStatus
  mine: boolean
  property: string
  propertyType: string
  address: string
  client: string
  clientId?: number | null
  due: string | null
  floorCount: number
}

export type TaskFloor = {
  /** order_files.id of the floor-plan file; also the report_workspaces.floor_key */
  id: string
  label: string
  fileName: string
  mime: string
  /** short-lived signed URL of the customer's floor plan */
  url: string
  /** 1-based PDF page the plan is on */
  page: number
  /** saved `Geometry` / `ConsultantReviewState` JSON, or null when the floor was never opened */
  geometry: unknown | null
  review: unknown | null
}

export type TaskPhoto = { kind: string; label: string; url: string }

export type Task = {
  id: string
  orderNumber: string
  status: OrderStatus
  client: string
  clientId?: number | null
  property: string
  propertyType: string
  address: string
  lat: number | null
  lng: number | null
  due: string | null
  floors: TaskFloor[]
  photos: TaskPhoto[]
  compassCenterDeg: number | null
  compassCenterCardinal: string | null
  compassEntranceDeg: number | null
  compassEntranceCardinal: string | null
  compassLastWallDeg: number | null
  compassLastWallCardinal: string | null
}
