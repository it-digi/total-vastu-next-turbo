// Edge-case integration tests against the LOCAL Supabase stack (`supabase start`).
//   pnpm --filter @repo/db test
// Complements rls.test.ts: location RPC authorisation / validation / write-once, cross-user isolation of
// orders / payments / invoices / reports, the floor-plan limit trigger, anonymous denial per table and role escalation.
// Every test owns unique data (`run` suffix) and everything it creates is removed in `after`.
import { after, before, describe, it } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "../src/database.types.ts"

const URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54421"
// Public demo keys of the local stack (not secrets). Override via env for other stacks.
const ANON =
  process.env.SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0"
const SERVICE =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU"

type Db = SupabaseClient<Database>
type Role = Database["public"]["Enums"]["app_role"]
type Status = Database["public"]["Enums"]["order_status"]
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(URL)) {
  throw new Error(`Refusing to run destructive tests against non-local Supabase: ${URL}`)
}
const admin: Db = createClient<Database>(URL, SERVICE, opts)
const anon = (): Db => createClient<Database>(URL, ANON, opts)

const PW = "Test-pass-12345!"
const run = randomUUID().slice(0, 8)
const pdf = new Blob(["%PDF-1.4 test"], { type: "application/pdf" })

const users: string[] = []
let seq = 0
async function makeUser(tag: string, roles: Role[] = []) {
  const email = `edge-${tag}-${run}-${seq++}@test.local`
  const { data, error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true })
  assert.ifError(error)
  const id = data.user!.id
  users.push(id)
  for (const role of roles) assert.ifError((await admin.from("user_roles").insert({ user_id: id, role })).error)
  const client: Db = createClient<Database>(URL, ANON, opts)
  assert.ifError((await client.auth.signInWithPassword({ email, password: PW })).error)
  return { id, client }
}
type U = Awaited<ReturnType<typeof makeUser>>

/** An order of `owner` created through the service role, walked to `status`; assigned to `generator` when given. */
async function makeOrder(customer: U, status: Status = "paid", generator?: U, location?: [number, number]) {
  // a customer may hold one draft at a time (orders_one_draft_per_user): drafts get their own customer
  const owner = status === "draft" ? await makeUser("draft") : customer
  const { data: product } = await admin.from("products").select("id").eq("kind", "report").eq("is_active", true).limit(1).single()
  const { data: prop, error: pe } = await admin.from("properties")
    .insert({ user_id: owner.id, property_type: "residential", name: `Edge ${randomUUID().slice(0, 6)}`, city: "Jaipur", latitude: location?.[0], longitude: location?.[1] })
    .select("id").single()
  assert.ifError(pe)
  const { data: order, error: oe } = await admin.from("orders").insert({ user_id: owner.id, product_id: product!.id, property_id: prop!.id }).select("id").single()
  assert.ifError(oe)
  const path: Status[] = ["awaiting_payment", "paid", "data_verification", "report_preparation", "in_review"]
  if (status === "delivered") path.push("delivered")
  const stop = status === "draft" ? -1 : path.indexOf(status)
  for (const s of path.slice(0, stop + 1)) {
    if (s === "data_verification" && generator) {
      assert.ifError((await admin.from("order_assignments").insert({ order_id: order!.id, user_id: generator.id, role: "report_generator" })).error)
    }
    if (s === "delivered") assert.ifError((await admin.from("reports").insert({ order_id: order!.id, user_id: owner.id, title: "Edge", pdf_path: `${order!.id}/edge.pdf` })).error)
    assert.ifError((await admin.from("orders").update({ status: s }).eq("id", order!.id)).error)
  }
  if (generator && !(await admin.from("order_assignments").select("id").eq("order_id", order!.id).eq("user_id", generator.id)).data?.length) {
    assert.ifError((await admin.from("order_assignments").insert({ order_id: order!.id, user_id: generator.id, role: "report_generator" })).error)
  }
  return { id: order!.id, propertyId: prop!.id, owner }
}

const coords = async (propertyId: string) => {
  const { data } = await admin.from("properties").select("latitude, longitude").eq("id", propertyId).single()
  return [data!.latitude, data!.longitude].map((n) => (n === null ? null : Number(n)))
}
const message = (r: { error: { message: string } | null }) => r.error?.message ?? ""

let CUST: U
let CUST2: U
let ADMIN: U
let RG: U
let RG2: U
let CONS: U

before(async () => {
  CUST = await makeUser("cust")
  CUST2 = await makeUser("cust2")
  ADMIN = await makeUser("admin", ["admin"])
  RG = await makeUser("rg", ["report_generator"])
  RG2 = await makeUser("rg2", ["report_generator"])
  CONS = await makeUser("cons", ["consultant"])
})

after(async () => {
  // children first: payments / reports restrict their parents
  const { data: pays } = await admin.from("payments").select("id").in("user_id", users)
  const payIds = (pays ?? []).map((p) => p.id)
  if (payIds.length) {
    await admin.from("invoices").delete().in("payment_id", payIds)
    await admin.from("refunds").delete().in("payment_id", payIds)
    await admin.from("payments").delete().in("id", payIds)
  }
  const { data: orders } = await admin.from("orders").select("id").in("user_id", users)
  const orderIds = (orders ?? []).map((o) => o.id)
  if (orderIds.length) {
    await admin.from("reports").delete().in("order_id", orderIds)
    const { data: files } = await admin.from("order_files").select("storage_path").in("order_id", orderIds)
    if (files?.length) await admin.storage.from("order-files").remove(files.map((f) => f.storage_path))
    await admin.from("order_assignments").delete().in("order_id", orderIds)
    await admin.from("orders").delete().in("id", orderIds)
  }
  await admin.from("properties").delete().in("user_id", users)
  for (const id of users) await admin.auth.admin.deleteUser(id).catch(() => {})
})

describe("set_property_location: validation", () => {
  const invalid: [string, number | null, number | null][] = [
    ["null latitude", null, 76.7],
    ["null longitude", 30.1, null],
    ["both null", null, null],
    ["latitude 91", 91, 76.7],
    ["latitude -91", -91, 76.7],
    ["latitude just over 90", 90.000001, 76.7],
    ["longitude 181", 30.1, 181],
    ["longitude -181", 30.1, -181],
    ["longitude just under -180", 30.1, -180.000001],
  ]
  for (const [label, lat, lng] of invalid) {
    it(`rejects ${label} and leaves the stored location untouched`, async () => {
      const order = await makeOrder(CUST, "data_verification", RG, [26.9, 75.8])
      const r = await RG.client.rpc("set_property_location", { p_order: order.id, p_latitude: lat as number, p_longitude: lng as number })
      assert.match(message(r), /invalid_location/)
      assert.deepEqual(await coords(order.propertyId), [26.9, 75.8])
    })
  }

  for (const [lat, lng] of [[90, 180], [-90, -180], [0, 0]] as const) {
    it(`accepts the boundary ${lat}, ${lng}`, async () => {
      const order = await makeOrder(CUST, "report_preparation", RG)
      assert.ifError((await RG.client.rpc("set_property_location", { p_order: order.id, p_latitude: lat, p_longitude: lng })).error)
      assert.deepEqual(await coords(order.propertyId), [lat, lng])
    })
  }

  it("replaces an existing location (unlike the customer's write-once save) in both preparation statuses", async () => {
    const order = await makeOrder(CUST, "data_verification", RG, [26.9, 75.8])
    assert.ifError((await RG.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30.1, p_longitude: 76.1 })).error)
    assert.deepEqual(await coords(order.propertyId), [30.1, 76.1])
    assert.ifError((await admin.from("orders").update({ status: "report_preparation" }).eq("id", order.id)).error)
    assert.ifError((await RG.client.rpc("set_property_location", { p_order: order.id, p_latitude: 12.5, p_longitude: 77.25 })).error)
    assert.deepEqual(await coords(order.propertyId), [12.5, 77.25])
  })
})

describe("set_property_location: who may call it", () => {
  it("refuses a report generator who is not assigned to the order", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    const r = await RG2.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30, p_longitude: 76 })
    assert.match(message(r), /forbidden/)
    assert.deepEqual(await coords(order.propertyId), [null, null])
  })

  it("refuses a generator assigned to a different order", async () => {
    const mine = await makeOrder(CUST, "data_verification", RG)
    const other = await makeOrder(CUST2, "data_verification", RG2)
    const r = await RG.client.rpc("set_property_location", { p_order: other.id, p_latitude: 30, p_longitude: 76 })
    assert.match(message(r), /forbidden/)
    assert.ifError((await RG.client.rpc("set_property_location", { p_order: mine.id, p_latitude: 30, p_longitude: 76 })).error)
  })

  it("refuses the customer who owns the order", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    assert.match(message(await CUST.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30, p_longitude: 76 })), /forbidden/)
    assert.deepEqual(await coords(order.propertyId), [null, null])
  })

  it("refuses an assigned consultant (only the report_generator assignment counts)", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    assert.ifError((await admin.from("order_assignments").insert({ order_id: order.id, user_id: CONS.id, role: "consultant" })).error)
    assert.match(message(await CONS.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30, p_longitude: 76 })), /forbidden/)
  })

  it("refuses a signed-out caller (execute is revoked from anon)", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    const r = await anon().rpc("set_property_location", { p_order: order.id, p_latitude: 30, p_longitude: 76 })
    assert.ok(r.error, "anon must not execute set_property_location")
    assert.deepEqual(await coords(order.propertyId), [null, null])
  })

  it("lets an admin set it without being assigned, and refuses an unknown order", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    assert.ifError((await ADMIN.client.rpc("set_property_location", { p_order: order.id, p_latitude: 28.6, p_longitude: 77.2 })).error)
    assert.deepEqual(await coords(order.propertyId), [28.6, 77.2])
    assert.match(message(await ADMIN.client.rpc("set_property_location", { p_order: randomUUID(), p_latitude: 28.6, p_longitude: 77.2 })), /workspace_locked/)
  })
})

describe("set_property_location: status lock", () => {
  for (const status of ["paid", "in_review", "delivered"] as const) {
    it(`is workspace_locked while the order is ${status}, even for the assigned generator`, async () => {
      const order = await makeOrder(CUST, status, RG, [26.9, 75.8])
      assert.match(message(await RG.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30, p_longitude: 76 })), /workspace_locked/)
      assert.deepEqual(await coords(order.propertyId), [26.9, 75.8])
    })
  }

  it("is locked for an admin too once the report is in review", async () => {
    const order = await makeOrder(CUST, "in_review", RG)
    assert.match(message(await ADMIN.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30, p_longitude: 76 })), /workspace_locked/)
  })

  it("does not let a direct property update bypass the lock", async () => {
    const order = await makeOrder(CUST, "data_verification", RG, [26.9, 75.8])
    const r = await CUST.client.from("properties").update({ latitude: 1, longitude: 1 }).eq("id", order.propertyId).select()
    assert.ok(r.error || (r.data ?? []).length === 0, "owner cannot move a submitted property")
    const g = await RG.client.from("properties").update({ latitude: 1, longitude: 1 }).eq("id", order.propertyId).select()
    assert.equal(g.data?.length ?? 0, 0, "generators have no direct write on properties")
    assert.deepEqual(await coords(order.propertyId), [26.9, 75.8])
  })
})

describe("save_property_location (customer, write-once)", () => {
  it("is refused to anon", async () => {
    const order = await makeOrder(CUST, "paid")
    const r = await anon().rpc("save_property_location", { p_order: order.id, p_latitude: 30, p_longitude: 76 })
    assert.ok(r.error)
  })

  it("rejects null and out-of-range coordinates", async () => {
    const order = await makeOrder(CUST, "paid")
    for (const [lat, lng] of [[null, 76], [30, null], [91, 76], [30, 181], [-90.5, 0]] as const) {
      const r = await CUST.client.rpc("save_property_location", { p_order: order.id, p_latitude: lat as number, p_longitude: lng as number })
      assert.match(message(r), /invalid_location/, `${lat},${lng}`)
    }
    assert.deepEqual(await coords(order.propertyId), [null, null])
  })

  it("writes once, then refuses a second save and keeps the first value", async () => {
    const order = await makeOrder(CUST, "paid")
    assert.ifError((await CUST.client.rpc("save_property_location", { p_order: order.id, p_latitude: 30.1, p_longitude: 76.1 })).error)
    assert.match(message(await CUST.client.rpc("save_property_location", { p_order: order.id, p_latitude: 31, p_longitude: 77 })), /order_locked/)
    assert.deepEqual(await coords(order.propertyId), [30.1, 76.1])
  })

  it("refuses when the generator already set the location, and the generator can still correct it", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    assert.ifError((await RG.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30.1, p_longitude: 76.1 })).error)
    assert.match(message(await CUST.client.rpc("save_property_location", { p_order: order.id, p_latitude: 1, p_longitude: 1 })), /order_locked/)
    assert.ifError((await RG.client.rpc("set_property_location", { p_order: order.id, p_latitude: 30.2, p_longitude: 76.2 })).error)
    assert.deepEqual(await coords(order.propertyId), [30.2, 76.2])
  })

  it("refuses someone else's order, a generator and a draft / delivered order", async () => {
    const mine = await makeOrder(CUST, "paid")
    assert.match(message(await CUST2.client.rpc("save_property_location", { p_order: mine.id, p_latitude: 30, p_longitude: 76 })), /order_locked/)
    assert.ok((await RG.client.rpc("save_property_location", { p_order: mine.id, p_latitude: 30, p_longitude: 76 })).error, "generators use set_property_location")
    const draft = await makeOrder(CUST, "draft")
    assert.match(message(await draft.owner.client.rpc("save_property_location", { p_order: draft.id, p_latitude: 30, p_longitude: 76 })), /order_locked/)
    const delivered = await makeOrder(CUST, "delivered", RG)
    assert.match(message(await CUST.client.rpc("save_property_location", { p_order: delivered.id, p_latitude: 30, p_longitude: 76 })), /order_locked/)
    assert.deepEqual(await coords(mine.propertyId), [null, null])
  })
})

describe("order, payment, invoice and report isolation", () => {
  let paidOrder: string
  let paymentId: string
  let invoiceId: string
  let reportId: string

  before(async () => {
    const draft = await CUST.client.rpc("save_order_draft", { p_property_type: "residential", p_name: `Iso ${run}`, p_city: "Pune" })
    assert.ifError(draft.error)
    paidOrder = draft.data!.id
    const path = `${CUST.id}/${paidOrder}/plan.pdf`
    assert.ifError((await CUST.client.storage.from("order-files").upload(path, pdf, { contentType: "application/pdf" })).error)
    assert.ifError((await CUST.client.from("order_files").insert({ order_id: paidOrder, kind: "floor_plan", storage_path: path, file_name: "plan.pdf", mime_type: "application/pdf", size_bytes: 10 })).error)
    const pay = await CUST.client.rpc("create_payment", { p_purpose: "report_order", p_ref: paidOrder })
    assert.ifError(pay.error)
    paymentId = pay.data!.id
    assert.ifError((await admin.rpc("mark_payment_paid", { p_payment: paymentId, p_provider_payment_id: `edge_${run}`, p_method: "upi" })).error)
    const inv = await admin.from("invoices").select("id").eq("payment_id", paymentId).single()
    assert.ifError(inv.error)
    invoiceId = inv.data!.id
    assert.ifError((await admin.from("order_assignments").insert({ order_id: paidOrder, user_id: RG.id, role: "report_generator" })).error)
    const rep = await admin.from("reports").insert({ order_id: paidOrder, user_id: CUST.id, title: "Iso" }).select("id").single()
    assert.ifError(rep.error)
    reportId = rep.data!.id
  })

  it("the owner sees their order, payment, invoice and file rows", async () => {
    assert.equal((await CUST.client.from("orders").select("id").eq("id", paidOrder)).data?.length, 1)
    assert.equal((await CUST.client.from("payments").select("id").eq("id", paymentId)).data?.length, 1)
    assert.equal((await CUST.client.from("invoices").select("id").eq("id", invoiceId)).data?.length, 1)
    assert.equal((await CUST.client.from("order_files").select("id").eq("order_id", paidOrder)).data?.length, 1)
  })

  it("another customer sees none of them, by id or by listing", async () => {
    assert.equal((await CUST2.client.from("orders").select("id").eq("id", paidOrder)).data?.length, 0)
    assert.equal((await CUST2.client.from("payments").select("id")).data?.length, 0)
    assert.equal((await CUST2.client.from("invoices").select("id")).data?.length, 0)
    assert.equal((await CUST2.client.from("order_files").select("id").eq("order_id", paidOrder)).data?.length, 0)
    assert.equal((await CUST2.client.from("order_events").select("id").eq("order_id", paidOrder)).data?.length, 0)
  })

  it("another customer cannot pay for, quote, or save a compass heading on the order", async () => {
    assert.ok((await CUST2.client.rpc("create_payment", { p_purpose: "report_order", p_ref: paidOrder })).error)
    assert.ok((await CUST2.client.rpc("quote_checkout", { p_purpose: "report_order", p_ref: paidOrder })).error)
    assert.ok((await CUST2.client.rpc("save_compass_heading", { p_order: paidOrder, p_slot: "center", p_deg: 10, p_cardinal: "N" })).error)
    const read = await admin.from("orders").select("compass_center_deg").eq("id", paidOrder).single()
    assert.equal(read.data!.compass_center_deg, null)
  })

  it("a generator sees the order but never its payment, invoice or the customer's profile row", async () => {
    assert.equal((await RG.client.from("orders").select("id").eq("id", paidOrder)).data?.length, 1)
    assert.equal((await RG.client.from("payments").select("id")).data?.length, 0)
    assert.equal((await RG.client.from("invoices").select("id")).data?.length, 0)
    assert.equal((await RG.client.from("profiles").select("id").eq("id", CUST.id)).data?.length, 0)
  })

  it("an unrelated generator, a consultant and the anonymous role cannot read the undelivered report", async () => {
    assert.equal((await RG.client.from("reports").select("id").eq("id", reportId)).data?.length, 1, "the assigned generator can")
    for (const [who, client] of [["rg2", RG2.client], ["consultant", CONS.client], ["customer (undelivered)", CUST.client], ["customer2", CUST2.client], ["anon", anon()]] as const) {
      const r = await client.from("reports").select("id").eq("id", reportId)
      assert.ok(r.error || r.data!.length === 0, `${who} must not read the report`)
    }
  })

  it("nobody but the service role can forge payments, invoices, reports or assignments", async () => {
    for (const [who, client] of [["customer", CUST.client], ["generator", RG.client], ["admin", ADMIN.client]] as const) {
      assert.ok((await client.from("payments").insert({ user_id: CUST.id, purpose: "report_order", order_id: paidOrder, base_paise: 1, amount_paise: 1 } as never)).error, `${who}: payments`)
      assert.ok((await client.from("invoices").insert({ payment_id: paymentId } as never)).error, `${who}: invoices`)
      assert.ok((await client.from("reports").insert({ order_id: paidOrder, user_id: CUST.id, title: "x" } as never)).error, `${who}: reports`)
      assert.ok((await client.from("order_assignments").insert({ order_id: paidOrder, user_id: RG2.id, role: "report_generator" } as never)).error, `${who}: assignments`)
    }
  })

  it("a generator cannot edit the order, its payment or its report row directly", async () => {
    const o = await RG.client.from("orders").update({ status: "delivered" } as never).eq("id", paidOrder).select()
    assert.ok(o.error || o.data!.length === 0)
    const p = await RG.client.from("payments").update({ status: "refunded" } as never).eq("id", paymentId).select()
    assert.ok(p.error || p.data!.length === 0)
    const r = await RG.client.from("reports").update({ delivered_at: new Date().toISOString() } as never).eq("id", reportId).select()
    assert.ok(r.error || r.data!.length === 0)
    const state = await admin.from("orders").select("status").eq("id", paidOrder).single()
    assert.equal(state.data!.status, "paid")
  })

  it("report workspaces are readable only by the assigned generator or an admin", async () => {
    const file = await admin.from("order_files").select("id").eq("order_id", paidOrder).single()
    const order = await makeOrder(CUST, "data_verification", RG)
    const path = `${CUST.id}/${order.id}/plan.pdf`
    assert.ifError((await admin.from("order_files").insert({ order_id: order.id, user_id: CUST.id, kind: "floor_plan", storage_path: path, file_name: "plan.pdf", mime_type: "application/pdf", size_bytes: 10 })).error)
    const floor = (await admin.from("order_files").select("id").eq("order_id", order.id).single()).data!.id
    assert.ok(file.data)
    assert.ifError((await RG.client.rpc("save_report_workspace", { p_order: order.id, p_floor: floor, p_geometry: { a: 1 } })).error)
    assert.ok((await RG2.client.rpc("save_report_workspace", { p_order: order.id, p_floor: floor, p_geometry: { a: 2 } })).error, "unassigned generator cannot save")
    assert.ok((await CUST.client.rpc("save_report_workspace", { p_order: order.id, p_floor: floor, p_geometry: { a: 3 } })).error, "customer cannot save")
    assert.equal((await RG.client.from("report_workspaces").select("geometry").eq("order_id", order.id)).data?.length, 1)
    assert.equal((await ADMIN.client.from("report_workspaces").select("geometry").eq("order_id", order.id)).data?.length, 1)
    for (const client of [RG2.client, CUST.client, CONS.client, anon()]) {
      const r = await client.from("report_workspaces").select("geometry").eq("order_id", order.id)
      assert.ok(r.error || r.data!.length === 0)
    }
    const stored = await admin.from("report_workspaces").select("geometry").eq("order_id", order.id).single()
    assert.deepEqual(stored.data!.geometry, { a: 1 })
  })

  it("an unknown floor key and a locked order are refused by save_report_workspace", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    assert.match(message(await RG.client.rpc("save_report_workspace", { p_order: order.id, p_floor: randomUUID(), p_geometry: {} })), /unknown_floor/)
    const locked = await makeOrder(CUST, "in_review", RG)
    assert.match(message(await RG.client.rpc("save_report_workspace", { p_order: locked.id, p_floor: randomUUID(), p_geometry: {} })), /workspace_locked/)
  })
})

describe("order_files floor-plan limit trigger", () => {
  const plan = async (owner: U, orderId: string, n: number) =>
    owner.client.from("order_files").insert({ order_id: orderId, kind: "floor_plan", storage_path: `${owner.id}/${orderId}/p${n}-${run}.pdf`, file_name: `p${n}.pdf`, mime_type: "application/pdf", size_bytes: 10 })

  it("accepts up to the configured number of floor plans and rejects the next", async () => {
    const max = (await admin.rpc("setting_int", { p_key: "max_floor_plans_per_order", p_default: 5 })).data!
    const owner = await makeUser("limit1")
    const draft = await owner.client.rpc("save_order_draft", { p_property_type: "residential", p_name: `Limit ${run}`, p_city: "Pune" })
    assert.ifError(draft.error)
    const id = draft.data!.id
    for (let n = 1; n <= max; n++) assert.ifError((await plan(owner, id, n)).error)
    assert.match(message(await plan(owner, id, max + 1)), /floor_plan_limit/)
    const rows = await admin.from("order_files").select("id", { count: "exact", head: true }).eq("order_id", id).eq("kind", "floor_plan")
    assert.equal(rows.count, max)
  })

  it("the limit is per order: a second order still takes plans", async () => {
    const other = await CUST2.client.rpc("save_order_draft", { p_property_type: "residential", p_name: `Limit2 ${run}`, p_city: "Pune" })
    assert.ifError(other.error)
    assert.ifError((await plan(CUST2, other.data!.id, 1)).error)
  })

  it("removing a plan frees a slot again", async () => {
    const owner = await makeUser("limit3")
    const draft = await owner.client.rpc("save_order_draft", { p_property_type: "industrial", p_name: `Limit3 ${run}`, p_city: "Pune" })
    assert.ifError(draft.error)
    const id = draft.data!.id
    const max = (await admin.rpc("setting_int", { p_key: "max_floor_plans_per_order", p_default: 5 })).data!
    for (let n = 1; n <= max; n++) assert.ifError((await plan(owner, id, n)).error)
    assert.ok((await plan(owner, id, 99)).error)
    assert.ifError((await owner.client.from("order_files").delete().eq("order_id", id).like("storage_path", "%/p1-%")).error)
    assert.ifError((await plan(owner, id, 100)).error)
  })

  it("rejects bad mime types, oversized files and a second photo for the same compass slot", async () => {
    const draft = await CUST2.client.rpc("save_order_draft", { p_property_type: "residential", p_name: `Limit4 ${run}`, p_city: "Pune" })
    assert.ifError(draft.error)
    const id = draft.data!.id
    const base = { order_id: id, kind: "floor_plan" as const, file_name: "x", mime_type: "application/pdf", size_bytes: 10 }
    assert.ok((await CUST2.client.from("order_files").insert({ ...base, storage_path: `${CUST2.id}/${id}/a.exe`, mime_type: "application/x-msdownload" })).error)
    assert.ok((await CUST2.client.from("order_files").insert({ ...base, storage_path: `${CUST2.id}/${id}/big.pdf`, size_bytes: 10 * 1024 * 1024 + 1 })).error)
    assert.ok((await CUST2.client.from("order_files").insert({ ...base, storage_path: `${CUST2.id}/${id}/zero.pdf`, size_bytes: 0 })).error)
    const slot = { ...base, kind: "compass_center" as const, mime_type: "image/png" }
    assert.ifError((await CUST2.client.from("order_files").insert({ ...slot, storage_path: `${CUST2.id}/${id}/c1.png` })).error)
    assert.ok((await CUST2.client.from("order_files").insert({ ...slot, storage_path: `${CUST2.id}/${id}/c2.png` })).error)
  })

  it("refuses a file row for someone else's order and cannot add files after payment", async () => {
    const owner = await makeUser("limit5")
    const theirs = await owner.client.rpc("save_order_draft", { p_property_type: "residential", p_name: `Limit5 ${run}`, p_city: "Pune" })
    assert.ifError(theirs.error)
    assert.ok((await plan(CUST2, theirs.data!.id, 1)).error, "another customer cannot attach to this order")
    const paid = await makeOrder(CUST, "paid")
    assert.ok((await plan(CUST, paid.id, 1)).error, "paid order is closed to new files")
  })
})

describe("anonymous access is denied per table", () => {
  const tables = [
    "order_files", "report_versions", "report_workspaces", "invoices", "order_events", "order_transitions", "coupons",
    "coupon_redemptions", "app_settings", "consultant_payouts", "question_replies", "questions", "notification_preferences",
    "bookings", "invoice_counters",
  ] as const
  for (const table of tables) {
    it(`anon reads no rows from ${table}`, async () => {
      const r = await anon().from(table).select("*")
      assert.ok(r.error || r.data!.length === 0, `anon must not read ${table}`)
    })
  }

  for (const table of ["orders", "properties", "payments", "order_assignments", "user_roles", "profiles", "reports", "notifications"] as const) {
    it(`anon cannot write to ${table}`, async () => {
      const ins = await anon().from(table).insert({} as never)
      assert.ok(ins.error, `insert into ${table}`)
      const upd = await anon().from(table).update({} as never).not("id", "is", null).select()
      assert.ok(upd.error || (upd.data ?? []).length === 0, `update ${table}`)
      const del = await anon().from(table).delete().not("id", "is", null).select()
      assert.ok(del.error || (del.data ?? []).length === 0, `delete ${table}`)
    })
  }

  it("anon cannot execute the staff and payment RPCs", async () => {
    const c = anon()
    const order = randomUUID()
    const calls = await Promise.all([
      c.rpc("claim_order", { p_order: order }),
      c.rpc("assign_order", { p_order: order, p_user: randomUUID(), p_role: "report_generator" }),
      c.rpc("staff_set_order_status", { p_order: order, p_status: "paid" }),
      c.rpc("create_payment", { p_purpose: "report_order", p_ref: order }),
      c.rpc("mark_payment_paid", { p_payment: randomUUID() }),
      c.rpc("save_report_workspace", { p_order: order, p_floor: "x", p_geometry: {} }),
      c.rpc("generator_tasks"),
      c.rpc("anonymise_user", { p_user: randomUUID() }),
    ])
    calls.forEach((r, i) => assert.ok(r.error, `rpc #${i} must fail for anon`))
  })
})

describe("role escalation attempts", () => {
  const ROLES: Role[] = ["admin", "report_generator", "consultant"]
  for (const role of ROLES) {
    it(`a customer cannot grant themselves ${role}`, async () => {
      const t = await makeUser(`esc-${role}`)
      assert.ok((await t.client.from("user_roles").insert({ user_id: t.id, role })).error)
      const { data } = await admin.from("user_roles").select("role").eq("user_id", t.id)
      assert.deepEqual(data?.map((r) => r.role), ["customer"])
    })
  }

  it("a generator, a consultant and a customer cannot grant a role to somebody else", async () => {
    for (const actor of [RG, CONS, CUST]) {
      const r = await actor.client.from("user_roles").insert({ user_id: CUST2.id, role: "admin" })
      assert.ok(r.error)
    }
    assert.equal((await admin.from("user_roles").select("role").eq("user_id", CUST2.id).eq("role", "admin")).data?.length, 0)
  })

  it("a customer cannot revoke or rewrite a staff role", async () => {
    const del = await CUST.client.from("user_roles").delete().eq("user_id", RG.id).select()
    assert.ok(del.error || del.data!.length === 0)
    const upd = await CUST.client.from("user_roles").update({ role: "admin" } as never).eq("user_id", RG.id).select()
    assert.ok(upd.error || upd.data!.length === 0)
    assert.equal((await admin.from("user_roles").select("role").eq("user_id", RG.id).eq("role", "report_generator")).data?.length, 1)
  })

  it("a generator cannot upgrade their own role row to admin", async () => {
    const upd = await RG.client.from("user_roles").update({ role: "admin" } as never).eq("user_id", RG.id).select()
    assert.ok(upd.error || upd.data!.length === 0)
    assert.equal((await RG.client.rpc("has_role", { r: "admin" })).data ?? false, false)
  })

  it("auth metadata cannot mint a role", async () => {
    const t = await makeUser("meta")
    await t.client.auth.updateUser({ data: { role: "admin", roles: ["admin"], app_role: "admin" } })
    await t.client.auth.refreshSession()
    const is = await t.client.rpc("is_admin")
    assert.equal(is.data, false)
    assert.ok((await t.client.rpc("assign_order", { p_order: randomUUID(), p_user: t.id, p_role: "report_generator" })).error)
  })

  it("a customer cannot set another user's profile or their own id", async () => {
    const other = await CUST.client.from("profiles").update({ full_name: "Hacked" }).eq("id", CUST2.id).select()
    assert.ok(other.error || other.data!.length === 0)
    const reid = await CUST.client.from("profiles").update({ id: CUST2.id } as never).eq("id", CUST.id).select()
    assert.ok(reid.error || reid.data!.length === 0)
    assert.notEqual((await admin.from("profiles").select("full_name").eq("id", CUST2.id).single()).data!.full_name, "Hacked")
  })

  it("only an admin can assign; a generator cannot hand the order to somebody else or claim an unpaid order", async () => {
    const order = await makeOrder(CUST, "paid")
    assert.ok((await RG.client.rpc("assign_order", { p_order: order.id, p_user: RG2.id, p_role: "report_generator" })).error)
    assert.ifError((await ADMIN.client.rpc("assign_order", { p_order: order.id, p_user: RG2.id, p_role: "report_generator" })).error)
    const draft = await makeOrder(CUST, "draft")
    assert.ok((await RG.client.rpc("claim_order", { p_order: draft.id })).error, "a draft is not in the queue")
  })

  it("a generator cannot deliver or cancel; a customer cannot push their order forward", async () => {
    const order = await makeOrder(CUST, "data_verification", RG)
    for (const status of ["delivered", "cancelled"] as const) {
      assert.ok((await RG.client.rpc("staff_set_order_status", { p_order: order.id, p_status: status })).error, status)
    }
    assert.ok((await CUST.client.rpc("staff_set_order_status", { p_order: order.id, p_status: "report_preparation" })).error)
    assert.equal((await admin.from("orders").select("status").eq("id", order.id).single()).data!.status, "data_verification")
  })
})
