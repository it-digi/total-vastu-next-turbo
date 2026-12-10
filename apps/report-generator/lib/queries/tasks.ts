import "server-only"
import { log } from "../logger"
import { createAdminClient } from "../supabase/admin"
import { createClient } from "../supabase/server"
import type { OrderStatus, Task, TaskFloor, TaskPhoto, TaskSummary } from "../tasks"
import { isUuid } from "../uuid"

const SIGNED_URL_SECONDS = 2 * 60 * 60
const PHOTO_LABEL: Record<string, string> = {
  compass_entrance: "Compass at the entrance",
  compass_center: "Compass at the centre",
  compass_last_wall: "Compass at the last wall",
}
const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ")

/** Orders assigned to this generator, plus unclaimed ones waiting for someone (one SQL call). */
export async function listTasks(): Promise<TaskSummary[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("generator_tasks")
  if (error) {
    log.error("tasks", "generator_tasks failed", undefined, error)
    throw new Error("Could not load your tasks.")
  }
  // generator_tasks doesn't return it; one extra lookup keeps the RPC (and its migration) untouched
  const ids = new Map<string, number | null>()
  if (data?.length) {
    const { data: rows } = await createAdminClient().from("orders").select("id, profiles(client_id)").in("id", data.map((t) => t.order_id))
    for (const r of rows ?? []) ids.set(r.id, r.profiles?.client_id ?? null)
  }
  return (data ?? []).map((t) => ({
    id: t.order_id,
    orderNumber: t.order_number,
    status: t.status,
    mine: t.mine,
    property: t.property_name,
    propertyType: t.property_type,
    address: join(t.address, t.city, t.state),
    client: t.client_name,
    clientId: ids.get(t.order_id) ?? null,
    due: t.expected_delivery_at,
    floorCount: t.floor_count,
  }))
}

/** One task for the workspace, or null when it is not assigned to the signed-in generator. */
export async function getTask(orderId: string, userId: string): Promise<Task | null> {
  if (!isUuid(orderId)) return null
  const supabase = await createClient()

  const { data: mine } = await supabase
    .from("order_assignments")
    .select("order_id")
    .eq("order_id", orderId)
    .eq("user_id", userId)
    .eq("role", "report_generator")
    .maybeSingle()
  if (!mine) return null

  const { data: o } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, user_id, expected_delivery_at, compass_center_deg, compass_center_cardinal, compass_entrance_deg, compass_entrance_cardinal, compass_last_wall_deg, compass_last_wall_cardinal, properties(name, property_type, address_line, city, state, latitude, longitude)",
    )
    .eq("id", orderId)
    .maybeSingle()
  if (!o) return null

  const admin = createAdminClient() // names of other people: profiles / consultants are not readable by generators
  const [files, workspaces, client] = await Promise.all([
    supabase.from("order_files").select("id, kind, file_name, mime_type, storage_path, created_at").eq("order_id", orderId).order("created_at"),
    supabase.from("report_workspaces").select("floor_key, page, geometry, review").eq("order_id", orderId),
    admin.from("profiles").select("full_name, client_id").eq("id", o.user_id).maybeSingle(),
  ])
  if (files.error) log.error("tasks", "order_files lookup failed", { orderId }, files.error)
  if (workspaces.error) log.error("tasks", "workspaces lookup failed", { orderId }, workspaces.error)

  const saved = new Map((workspaces.data ?? []).map((w) => [w.floor_key, w]))
  const signed = async (path: string) => (await supabase.storage.from("order-files").createSignedUrl(path, SIGNED_URL_SECONDS)).data?.signedUrl ?? null

  const floors: TaskFloor[] = []
  const photos: TaskPhoto[] = []
  let n = 0
  for (const f of files.data ?? []) {
    const url = await signed(f.storage_path)
    if (!url) log.warn("tasks", "no signed url for order file", { orderId, fileId: f.id })
    if (f.kind === "floor_plan") {
      const w = saved.get(f.id)
      floors.push({
        id: f.id,
        label: `Floor ${++n}`,
        fileName: f.file_name,
        mime: f.mime_type,
        url: url ?? "",
        page: w?.page ?? 1,
        geometry: w?.geometry && Object.keys(w.geometry as object).length > 0 ? w.geometry : null,
        review: w?.review ?? null,
      })
    } else if (url) {
      photos.push({ kind: f.kind, label: PHOTO_LABEL[f.kind] ?? f.kind, url })
    }
  }

  const p = o.properties
  return {
    id: o.id,
    orderNumber: o.order_number,
    status: o.status as OrderStatus,
    client: client.data?.full_name?.trim() || "Client",
    clientId: client.data?.client_id ?? null,
    property: p?.name ?? "Property",
    propertyType: p?.property_type ?? "residential",
    address: join(p?.address_line, p?.city, p?.state),
    lat: p?.latitude ?? null,
    lng: p?.longitude ?? null,
    due: o.expected_delivery_at,
    floors,
    photos,
    compassCenterDeg: o.compass_center_deg,
    compassCenterCardinal: o.compass_center_cardinal,
    compassEntranceDeg: o.compass_entrance_deg,
    compassEntranceCardinal: o.compass_entrance_cardinal,
    compassLastWallDeg: o.compass_last_wall_deg,
    compassLastWallCardinal: o.compass_last_wall_cardinal,
  }
}
