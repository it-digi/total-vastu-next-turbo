// Integration tests for the report-generator pipeline against the LOCAL Supabase stack.
//   pnpm --filter @repo/db test
// claim -> verify -> prepare (workspace saves) -> deliver -> customer reads it; a consultant sees it only via a paid booking.
import { after, before, describe, it } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "../src/database.types.ts"

const URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54421"
const ANON =
  process.env.SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0"
const SERVICE =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU"

type Db = SupabaseClient<Database>
type Role = Database["public"]["Enums"]["app_role"]
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(URL)) {
  throw new Error(`Refusing to run destructive tests against non-local Supabase: ${URL}`)
}
const admin: Db = createClient<Database>(URL, SERVICE, opts)
const PW = "Test-pass-12345!"
const run = randomUUID().slice(0, 8)
const PDF = new Blob(["%PDF-1.4 report"], { type: "application/pdf" })

async function makeUser(tag: string, roles: Role[] = []) {
  const { data, error } = await admin.auth.admin.createUser({ email: `${tag}-${run}@test.local`, password: PW, email_confirm: true })
  assert.ifError(error)
  const id = data.user!.id
  for (const role of roles) assert.ifError((await admin.from("user_roles").insert({ user_id: id, role })).error)
  const client: Db = createClient<Database>(URL, ANON, opts)
  assert.ifError((await client.auth.signInWithPassword({ email: `${tag}-${run}@test.local`, password: PW })).error)
  return { id, client }
}
type U = Awaited<ReturnType<typeof makeUser>>

let CUSTOMER: U, RG: U, RG2: U, CONS: U, OUTSIDER: U
let orderId: string
let floorId: string
let consultantRow: string | undefined
const users: string[] = []

before(async () => {
  CUSTOMER = await makeUser("rgc-customer")
  RG = await makeUser("rgc-rg", ["report_generator"])
  RG2 = await makeUser("rgc-rg2", ["report_generator"])
  CONS = await makeUser("rgc-cons", ["consultant"])
  OUTSIDER = await makeUser("rgc-outsider", ["consultant"])
  users.push(CUSTOMER.id, RG.id, RG2.id, CONS.id, OUTSIDER.id)

  const { data: product } = await admin.from("products").select("id").eq("kind", "report").limit(1).single()
  const { data: prop } = await admin
    .from("properties").insert({ user_id: CUSTOMER.id, property_type: "residential", name: "Test House", city: "Mohali", state: "Punjab" }).select("id").single()
  const { data: order } = await admin.from("orders").insert({ user_id: CUSTOMER.id, product_id: product!.id, property_id: prop!.id }).select("id").single()
  orderId = order!.id
  for (const s of ["awaiting_payment", "paid"] as const) assert.ifError((await admin.from("orders").update({ status: s }).eq("id", orderId)).error)
  const path = `${CUSTOMER.id}/${orderId}/plan.pdf`
  assert.ifError((await admin.storage.from("order-files").upload(path, PDF, { contentType: "application/pdf" })).error)
  const { data: file, error } = await admin
    .from("order_files").insert({ order_id: orderId, user_id: CUSTOMER.id, kind: "floor_plan", storage_path: path, file_name: "plan.pdf", mime_type: "application/pdf", size_bytes: 15 }).select("id").single()
  assert.ifError(error)
  floorId = file!.id
})

after(async () => {
  await admin.from("bookings").delete().eq("order_id", orderId)
  if (consultantRow) await admin.from("consultants").delete().eq("id", consultantRow)
  await admin.from("reports").delete().eq("order_id", orderId)
  await admin.from("orders").delete().eq("id", orderId)
  for (const id of users) await admin.auth.admin.deleteUser(id).catch(() => {})
})

const status = async () => (await admin.from("orders").select("status").eq("id", orderId).single()).data!.status

describe("report generator pipeline", () => {
  it("lists unclaimed paid orders for generators only", async () => {
    for (const rg of [RG, RG2]) {
      const { data, error } = await rg.client.rpc("generator_tasks")
      assert.ifError(error)
      const row = data!.find((t) => t.order_id === orderId)
      assert.ok(row, "queue shows the paid order")
      assert.equal(row.mine, false)
      assert.equal(row.floor_count, 1)
      assert.equal(row.property_name, "Test House")
    }
    for (const other of [CUSTOMER, CONS]) assert.ok((await other.client.rpc("generator_tasks")).error, "non-generators are refused")
  })

  it("lets one generator claim; the order leaves everyone else's queue", async () => {
    assert.ifError((await RG.client.rpc("claim_order", { p_order: orderId })).error)
    assert.ok((await RG2.client.rpc("claim_order", { p_order: orderId })).error, "second claim fails")
    const mine = (await RG.client.rpc("generator_tasks")).data!.find((t) => t.order_id === orderId)
    assert.equal(mine?.mine, true)
    assert.equal((await RG2.client.rpc("generator_tasks")).data!.find((t) => t.order_id === orderId), undefined)
  })

  it("cannot save a workspace before verification starts, nor as someone else", async () => {
    const geometry = { plot: [], rooms: [] }
    assert.ok((await RG.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: geometry })).error, "paid = locked")
    assert.ifError((await RG.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "data_verification" })).error)
    assert.ok((await RG2.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: geometry })).error, "unassigned generator")
    assert.ok((await CUSTOMER.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: geometry })).error, "customer")
  })

  it("saves, reads back and validates workspaces", async () => {
    const geometry = { plot: [{ x: 1, y: 2 }], rooms: [{ id: "r1" }], upBearing: 270 }
    const saved = await RG.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: geometry, p_review: { findings: {} }, p_page: 2 })
    assert.ifError(saved.error)
    assert.ok(saved.data)
    const read = await RG.client.from("report_workspaces").select("floor_key, page, geometry, review").eq("order_id", orderId)
    assert.deepEqual(read.data, [{ floor_key: floorId, page: 2, geometry, review: { findings: {} } }])
    // upsert, not duplicate
    assert.ifError((await RG.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: { ...geometry, upBearing: 90 } })).error)
    assert.equal((await RG.client.from("report_workspaces").select("floor_key").eq("order_id", orderId)).data!.length, 1)
    // unknown floor / non-object / oversized
    assert.ok((await RG.client.rpc("save_report_workspace", { p_order: orderId, p_floor: randomUUID(), p_geometry: geometry })).error)
    assert.ok((await RG.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: [] as never })).error)
    assert.ok((await RG.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: { blob: "x".repeat(2 * 1024 * 1024 + 1) } })).error)
    // privacy
    assert.equal((await RG2.client.from("report_workspaces").select("floor_key")).data!.length, 0)
    assert.equal((await CUSTOMER.client.from("report_workspaces").select("floor_key")).data!.length, 0)
    assert.ok((await RG.client.from("report_workspaces").insert({ order_id: orderId, floor_key: "x", geometry: {} })).error, "no direct writes")
  })

  it("reads the customer's floor plan through RLS and storage", async () => {
    const files = await RG.client.from("order_files").select("id, storage_path").eq("order_id", orderId)
    assert.equal(files.data!.length, 1)
    const dl = await RG.client.storage.from("order-files").download(files.data![0]!.storage_path)
    assert.ifError(dl.error)
    // customers' files are not readable by other customers
    assert.equal((await OUTSIDER.client.storage.from("order-files").download(files.data![0]!.storage_path)).data, null)
    assert.equal((await OUTSIDER.client.from("order_files").select("id").eq("order_id", orderId)).data!.length, 0)
  })

  it("refuses delivery until the order is in report_preparation", async () => {
    const args = { p_order: orderId, p_path: `${orderId}/v1.pdf`, p_size: 15, p_pages: 10 }
    assert.ok((await RG.client.rpc("deliver_generated_report", args)).error, "data_verification")
    assert.ifError((await RG.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "report_preparation" })).error)
    assert.equal(await status(), "report_preparation")
  })

  it("delivers straight to the customer: version published, summary stored, no review step", async () => {
    const path = `${orderId}/v1.pdf`
    assert.ok((await RG2.client.storage.from("reports").upload(path, PDF, { contentType: "application/pdf" })).error, "unassigned generator cannot upload")
    assert.ifError((await RG.client.storage.from("reports").upload(path, PDF, { contentType: "application/pdf" })).error)
    const base = { p_order: orderId, p_size: 15, p_pages: 10 }
    assert.ok((await RG2.client.rpc("deliver_generated_report", { ...base, p_path: path })).error, "unassigned generator")
    assert.ok((await RG.client.rpc("deliver_generated_report", { ...base, p_path: `${randomUUID()}/v1.pdf` })).error, "path must sit under the order")
    // the removed approval functions are really gone
    assert.ok((await CONS.client.rpc("consultant_review_report" as never, { p_order: orderId, p_approve: true } as never)).error)
    const ok = await RG.client.rpc("deliver_generated_report", {
      ...base, p_path: path,
      p_analysis: { facing: "East", floors: 1 }, p_directions: [{ direction: "NE", note: "deficient" }], p_remedies: [{ title: "Kitchen", detail: "Move it" }],
      p_notes: "Final",
    })
    assert.ifError(ok.error)
    assert.equal(ok.data!.current_version, 1)
    assert.equal(await status(), "delivered")
    const rep = (await admin.from("reports").select("directions_summary, remedies, delivered_at, page_count").eq("order_id", orderId).single()).data!
    assert.deepEqual(rep.directions_summary, { facing: "East", floors: 1, directions: [{ direction: "NE", note: "deficient" }] })
    assert.deepEqual(rep.remedies, [{ title: "Kitchen", detail: "Move it" }])
    assert.ok(rep.delivered_at)
    assert.equal(rep.page_count, 10)
    const events = (await admin.from("order_events").select("status, note").eq("order_id", orderId).order("id")).data!
    assert.deepEqual(events.map((e) => e.status), ["awaiting_payment", "paid", "data_verification", "report_preparation", "delivered"])
    assert.equal(events.at(-1)!.note, "Final")
    assert.equal((await admin.from("notifications").select("id").eq("user_id", CUSTOMER.id).eq("kind", "order_delivered")).data!.length, 1)
  })

  it("lets the customer read and download the report at once", async () => {
    const mine = await CUSTOMER.client.from("reports").select("pdf_path, current_version, delivered_at").eq("order_id", orderId).single()
    assert.ifError(mine.error)
    assert.equal(mine.data!.pdf_path, `${orderId}/v1.pdf`)
    assert.ifError((await CUSTOMER.client.storage.from("reports").download(`${orderId}/v1.pdf`)).error)
    assert.equal((await OUTSIDER.client.storage.from("reports").download(`${orderId}/v1.pdf`)).data, null, "other users cannot")
  })

  it("is final: nothing edits or re-delivers a delivered order", async () => {
    assert.ok((await RG.client.rpc("save_report_workspace", { p_order: orderId, p_floor: floorId, p_geometry: {} })).error)
    assert.ok((await RG.client.rpc("deliver_generated_report", { p_order: orderId, p_path: `${orderId}/v1.pdf`, p_size: 15, p_pages: 10 })).error)
  })

  it("shows the report to a consultant only through a paid booking attached to the order", async () => {
    const readable = async (u: U) => (await u.client.from("reports").select("id").eq("order_id", orderId)).data!.length
    const { data: c } = await admin.from("consultants").insert({ profile_id: CONS.id, slug: `rgc-${run}`, name: "Test Consultant", fee_paise: 0 }).select("id").single()
    consultantRow = c!.id
    assert.equal(await readable(CONS), 0, "no booking at all")

    const starts = new Date(Date.now() + 3 * 86_400_000)
    const { data: b, error } = await admin.from("bookings").insert({
      user_id: CUSTOMER.id, consultant_id: consultantRow, order_id: orderId,
      starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + 3_600_000).toISOString(), fee_paise: 0, hold_expires_at: new Date(Date.now() + 900_000).toISOString(),
    }).select("id").single()
    assert.ifError(error)
    assert.equal(await readable(CONS), 0, "booking not paid yet")

    assert.ifError((await admin.from("bookings").update({ status: "confirmed" }).eq("id", b!.id)).error)
    assert.equal(await readable(CONS), 1, "paid booking")
    assert.ifError((await CONS.client.storage.from("reports").download(`${orderId}/v1.pdf`)).error)
    assert.equal(await readable(OUTSIDER), 0, "another consultant without a booking")
    assert.equal((await OUTSIDER.client.storage.from("reports").download(`${orderId}/v1.pdf`)).data, null)

    assert.ifError((await admin.from("bookings").update({ status: "cancelled" }).eq("id", b!.id)).error)
    assert.equal(await readable(CONS), 0, "cancelled booking")
  })
})
