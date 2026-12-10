// Integration tests against the LOCAL Supabase stack (`supabase start`).
//   pnpm --filter @repo/db test
// Verifies RLS, column grants, roles, checkout / booking / refund RPCs, staff workflow, storage
// policies, the notification queue, audit log and realtime.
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
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(URL)) {
  throw new Error(`Refusing to run destructive tests against non-local Supabase: ${URL}`)
}
const admin: Db = createClient<Database>(URL, SERVICE, opts)

const PW = "Test-pass-12345!"
const run = randomUUID().slice(0, 8)

async function makeUser(tag: string, roles: Role[] = []) {
  const email = `${tag}-${run}@test.local`
  const { data, error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true })
  assert.ifError(error)
  const id = data.user!.id
  for (const role of roles) {
    const { error: e } = await admin.from("user_roles").insert({ user_id: id, role })
    assert.ifError(e)
  }
  const client: Db = createClient<Database>(URL, ANON, opts)
  const { error: se } = await client.auth.signInWithPassword({ email, password: PW })
  assert.ifError(se)
  return { id, client }
}

const pdf = new Blob(["%PDF-1.4 test"], { type: "application/pdf" })
const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" })

async function completeOrder(u: { id: string; client: Db }, orderId: string) {
  const base = `${u.id}/${orderId}`
  const files = [
    { kind: "floor_plan", path: `${base}/plan-${randomUUID()}.pdf`, blob: pdf, mime: "application/pdf" },
    { kind: "compass_entrance", path: `${base}/entrance.png`, blob: png, mime: "image/png" },
    { kind: "compass_center", path: `${base}/center.png`, blob: png, mime: "image/png" },
    { kind: "compass_last_wall", path: `${base}/last.png`, blob: png, mime: "image/png" },
  ] as const
  for (const f of files) {
    const up = await u.client.storage.from("order-files").upload(f.path, f.blob, { contentType: f.mime })
    assert.ifError(up.error)
    const ins = await u.client.from("order_files").insert({
      order_id: orderId, kind: f.kind, storage_path: f.path, file_name: f.path.split("/").pop()!,
      mime_type: f.mime, size_bytes: 10,
    })
    assert.ifError(ins.error)
  }
  // Checkout needs the three AI-read headings on the order (the photos above are the legacy flow).
  for (const [slot, deg, card] of [["entrance", 90, "E"], ["center", 180, "S"], ["lastWall", 270, "W"]] as const) {
    assert.ifError((await u.client.rpc("save_compass_heading", { p_order: orderId, p_slot: slot, p_deg: deg, p_cardinal: card })).error)
  }
}

type U = Awaited<ReturnType<typeof makeUser>>
let A: U
let B: U
let STAFF: U // admin
let RG: U // report generator
let RG2: U // another report generator (never assigned)
let CONS: U // consultant
let consultantId: string
const cleanup: string[] = []

before(async () => {
  // make the suite re-runnable: clear leftover booking data from earlier runs (local DB only)
  await admin.from("refunds").delete().not("id", "is", null)
  await admin.from("payments").delete().not("booking_id", "is", null)
  await admin.from("bookings").delete().not("id", "is", null)
  A = await makeUser("alice")
  B = await makeUser("bob")
  STAFF = await makeUser("staff", ["admin"])
  RG = await makeUser("rg", ["report_generator"])
  RG2 = await makeUser("rg2", ["report_generator"])
  CONS = await makeUser("cons", ["consultant"])
  const { data } = await admin.from("consultants").select("id").eq("slug", "meera-sharma").single()
  consultantId = data!.id
})

after(async () => {
  await admin.from("consultants").update({ profile_id: null }).eq("id", consultantId)
  for (const id of cleanup) await admin.auth.admin.deleteUser(id).catch(() => {})
})

describe("anonymous visitors", () => {
  const anon: Db = createClient<Database>(URL, ANON, opts)
  it("can browse the public catalog but nothing private", async () => {
    const dir = await anon.from("consultants").select("slug").eq("is_active", true)
    assert.ifError(dir.error)
    assert.ok(dir.data!.length >= 3)
    const prods = await anon.from("products").select("sku, price_paise").eq("is_active", true)
    assert.ifError(prods.error)
    assert.ok(prods.data!.some((p) => p.sku === "report-residential" && p.price_paise === 299900))
    for (const table of [
      "orders", "payments", "bookings", "profiles", "notifications", "reports", "properties", "user_roles",
      "audit_log", "refunds", "payment_events", "notification_deliveries", "order_assignments",
    ] as const) {
      const r = await anon.from(table).select("*")
      assert.ok(r.error || r.data!.length === 0, `anon must not read ${table}`)
    }
    const rpc = await anon.rpc("create_booking", { p_consultant: randomUUID(), p_starts_at: new Date().toISOString() })
    assert.ok(rpc.error, "anon cannot book")
    const draft = await anon.rpc("save_order_draft", { p_property_type: "residential", p_name: "x", p_city: "y" })
    assert.ok(draft.error, "anon cannot create orders")
  })
})

describe("profiles + roles", () => {
  it("auto-creates a profile with the customer role and exposes only own rows", async () => {
    const { data } = await A.client.from("profiles").select("id")
    assert.equal(data?.length, 1)
    assert.equal(data![0]!.id, A.id)
    const roles = await A.client.from("user_roles").select("user_id, role")
    assert.deepEqual(roles.data, [{ user_id: A.id, role: "customer" }])
  })
  it("blocks self role escalation (insert / delete / profile columns)", async () => {
    const grant = await A.client.from("user_roles").insert({ user_id: A.id, role: "admin" })
    assert.ok(grant.error, "customers cannot grant themselves roles")
    const profile = await A.client.from("profiles").update({ phone: "+910000000000" } as never).eq("id", A.id)
    assert.ok(profile.error, "phone is not user-writable")
    const { data } = await admin.from("user_roles").select("role").eq("user_id", A.id)
    assert.deepEqual(data?.map((r) => r.role), ["customer"])
  })
  it("lets admins grant and revoke roles, and the change is audited", async () => {
    const t = await makeUser("tmp")
    cleanup.push(t.id)
    const grant = await STAFF.client.from("user_roles").insert({ user_id: t.id, role: "consultant" })
    assert.ifError(grant.error)
    const revoke = await STAFF.client.from("user_roles").delete().eq("user_id", t.id).eq("role", "consultant")
    assert.ifError(revoke.error)
    const log = await STAFF.client.from("audit_log").select("action").eq("table_name", "user_roles").eq("row_id", t.id)
    assert.ok(log.data!.some((l) => l.action === "INSERT") && log.data!.some((l) => l.action === "DELETE"))
    const peek = await A.client.from("audit_log").select("id")
    assert.equal(peek.data?.length ?? 0, 0, "customers cannot read the audit log")
  })
})

describe("catalog", () => {
  it("is admin-write only and audited", async () => {
    const sku = `test-${run}`
    const bad = await A.client.from("products").insert({ sku, name: "x", price_paise: 1 })
    assert.ok(bad.error, "customers cannot create products")
    const ok = await STAFF.client.from("products").insert({ sku, name: "Test product", price_paise: 100, is_active: false }).select().single()
    assert.ifError(ok.error)
    const upd = await STAFF.client.from("products").update({ price_paise: 200 }).eq("id", ok.data!.id)
    assert.ifError(upd.error)
    const log = await STAFF.client.from("audit_log").select("action, old_data, new_data").eq("table_name", "products").eq("row_id", ok.data!.id)
    assert.equal(log.data?.length, 2)
    await admin.from("products").delete().eq("id", ok.data!.id)
  })
  it("resolves the product for a property type", async () => {
    const res = await A.client.rpc("default_report_product", { p_type: "residential" })
    assert.ifError(res.error)
    const ind = await A.client.rpc("default_report_product", { p_type: "industrial" })
    assert.notEqual(res.data, ind.data)
    const off = await A.client.rpc("default_report_product", { p_type: "commercial" })
    assert.equal(off.data, null, "inactive product is not sold")
  })
})

describe("orders + files + checkout", () => {
  let orderId: string
  let propertyId: string
  let paymentId: string

  it("creates one draft via RPC; direct writes and a 2nd draft are impossible", async () => {
    const { data, error } = await A.client.rpc("save_order_draft", {
      p_property_type: "residential", p_name: "3 BHK", p_city: "Mohali", p_state: "Punjab",
    })
    assert.ifError(error)
    orderId = data!.id
    propertyId = data!.property_id
    assert.equal(data!.status, "draft")
    assert.match(data!.order_number, /^VST-\d+$/)

    const again = await A.client.rpc("save_order_draft", { p_property_type: "industrial", p_name: "Plant", p_city: "Pune" })
    assert.equal(again.data!.id, orderId, "second call edits the same draft")
    assert.notEqual(again.data!.product_id, data!.product_id, "changing type switches product")
    const back = await A.client.rpc("save_order_draft", { p_property_type: "residential", p_name: "3 BHK", p_city: "Mohali", p_state: "Punjab" })
    assert.equal(back.data!.id, orderId)

    const direct = await A.client.from("orders").insert({ product_id: data!.product_id, property_id: propertyId } as never)
    assert.ok(direct.error, "no direct order inserts")
    const upd = await A.client.from("orders").update({ status: "paid" } as never).eq("id", orderId)
    assert.ok(upd.error, "cannot update status")
    const amt = await A.client.from("orders").update({ amount_paise: 1 } as never).eq("id", orderId)
    assert.ok(amt.error, "cannot update amount")

    const view = await A.client.from("orders").select("id, properties(name, city, state, property_type)").eq("id", orderId).single()
    assert.deepEqual(view.data!.properties, { name: "3 BHK", city: "Mohali", state: "Punjab", property_type: "residential" })

    const bad = await A.client.rpc("save_order_draft", { p_property_type: "residential", p_name: "   ", p_city: "x" })
    assert.ok(bad.error, "blank name rejected")
    const inactive = await A.client.rpc("save_order_draft", { p_property_type: "commercial", p_name: "Shop", p_city: "Delhi" })
    assert.match(inactive.error?.message ?? "", /product_unavailable/)
  })

  it("isolates other customers", async () => {
    const { data } = await B.client.from("orders").select("id").eq("id", orderId)
    assert.equal(data?.length, 0)
    const props = await B.client.from("properties").select("id").eq("id", propertyId)
    assert.equal(props.data?.length, 0)
    const edit = await B.client.from("properties").update({ city: "Hacked" }).eq("id", propertyId).select()
    assert.equal(edit.data?.length ?? 0, 0)
  })

  it("storage: owner-only upload under <uid>/<order>/", async () => {
    const evil = await B.client.storage.from("order-files").upload(`${A.id}/${orderId}/evil.png`, png, { contentType: "image/png" })
    assert.ok(evil.error, "B cannot write into A's folder")
    const wrongOrder = await A.client.storage.from("order-files").upload(`${A.id}/${randomUUID()}/x.png`, png, { contentType: "image/png" })
    assert.ok(wrongOrder.error, "cannot upload for an order that is not yours")
    const badMime = await A.client.storage.from("order-files").upload(`${A.id}/${orderId}/x.exe`, new Blob(["MZ"], { type: "application/x-msdownload" }), { contentType: "application/x-msdownload" })
    assert.ok(badMime.error, "mime allow-list enforced")
  })

  it("rejects incomplete order at checkout, rejects mismatched file path", async () => {
    const early = await A.client.rpc("create_payment", { p_purpose: "report_order", p_ref: orderId })
    assert.match(early.error?.message ?? "", /order_incomplete/)

    const bad = await A.client.from("order_files").insert({
      order_id: orderId, kind: "floor_plan", storage_path: `${B.id}/${orderId}/x.pdf`,
      file_name: "x.pdf", mime_type: "application/pdf", size_bytes: 10,
    })
    assert.ok(bad.error, "path must live under own <uid>/<order>/")
  })

  it("completes files; one photo per compass slot", async () => {
    await completeOrder(A, orderId)
    const dup = await A.client.from("order_files").insert({
      order_id: orderId, kind: "compass_center", storage_path: `${A.id}/${orderId}/center2.png`,
      file_name: "c2.png", mime_type: "image/png", size_bytes: 10,
    })
    assert.ok(dup.error, "duplicate compass slot rejected")
    const seen = await B.client.from("order_files").select("id").eq("order_id", orderId)
    assert.equal(seen.data?.length, 0)
    const signed = await B.client.storage.from("order-files").createSignedUrl(`${A.id}/${orderId}/entrance.png`, 60)
    assert.ok(signed.error, "B cannot sign A's file")
  })

  it("prices server-side with tax, applies coupon, rejects bad coupon", async () => {
    const bad = await A.client.rpc("quote_checkout", { p_purpose: "report_order", p_ref: orderId, p_coupon: "NOPE" })
    assert.match(bad.error?.message ?? "", /coupon_invalid/)
    const q = await A.client.rpc("quote_checkout", { p_purpose: "report_order", p_ref: orderId, p_coupon: "welcome10" })
    assert.ifError(q.error)
    // 18% GST is included in the price: 269910 - round(269910 / 1.18)
    assert.deepEqual(q.data, [{ base_paise: 299900, discount_paise: 29990, tax_paise: 41173, total_paise: 269910 }])

    const seeCoupons = await A.client.from("coupons").select("id")
    assert.equal(seeCoupons.data?.length, 0, "customers cannot enumerate coupons")

    const pay = await A.client.rpc("create_payment", { p_purpose: "report_order", p_ref: orderId, p_coupon: "WELCOME10", p_method: "upi" })
    assert.ifError(pay.error)
    assert.equal(pay.data!.amount_paise, 134910)
    assert.equal(pay.data!.tax_paise, 20579)
    assert.equal(pay.data!.tax_rate_bp, 1800)
    paymentId = pay.data!.id
    const again = await A.client.rpc("create_payment", { p_purpose: "report_order", p_ref: orderId, p_coupon: "WELCOME10" })
    assert.equal(again.data!.id, paymentId, "re-checkout reuses the open payment")
    const ord = await admin.from("orders").select("status, amount_paise").eq("id", orderId).single()
    assert.equal(ord.data!.status, "awaiting_payment")
    assert.equal(ord.data!.amount_paise, 134910)
  })

  it("customers cannot capture or forge payments, or refund", async () => {
    const cap = await A.client.rpc("mark_payment_paid", { p_payment: paymentId })
    assert.ok(cap.error, "mark_payment_paid is service-role only")
    const ins = await A.client.from("payments").insert({
      user_id: A.id, purpose: "report_order", order_id: orderId, base_paise: 0, amount_paise: 0,
    } as never)
    assert.ok(ins.error)
    const upd = await A.client.from("payments").update({ status: "paid" } as never).eq("id", paymentId)
    assert.ok(upd.error)
    const other = await B.client.from("payments").select("id")
    assert.equal(other.data?.length, 0)
    const refund = await A.client.rpc("request_refund", { p_payment: paymentId, p_amount: 1 })
    assert.ok(refund.error, "customers cannot request refunds")
  })

  it("capture moves order to paid, writes event + notification, locks editing; capture is idempotent", async () => {
    const paid = await admin.rpc("mark_payment_paid", { p_payment: paymentId, p_provider_payment_id: `stub_${run}`, p_method: "upi" })
    assert.ifError(paid.error)
    const again = await admin.rpc("mark_payment_paid", { p_payment: paymentId })
    assert.ifError(again.error)

    const ord = await A.client.from("orders").select("status, paid_at, expected_delivery_at").eq("id", orderId).single()
    assert.equal(ord.data!.status, "paid")
    assert.ok(ord.data!.paid_at && ord.data!.expected_delivery_at)

    const ev = await A.client.from("order_events").select("from_status, status").eq("order_id", orderId).order("id")
    assert.deepEqual(ev.data, [
      { from_status: "draft", status: "awaiting_payment" },
      { from_status: "awaiting_payment", status: "paid" },
    ])
    const note = await A.client.from("notifications").select("kind, data").eq("kind", "order_paid")
    assert.equal(note.data?.length, 1)
    assert.equal((note.data![0]!.data as { order_id: string }).order_id, orderId)

    const lockProp = await A.client.from("properties").update({ city: "Changed" }).eq("id", propertyId)
    assert.match(lockProp.error?.message ?? "", /property_locked/, "property frozen once the order is submitted")
    const delFile = await A.client.from("order_files").delete().eq("order_id", orderId).select()
    assert.equal(delFile.data?.length ?? 0, 0, "files locked after payment")
    const delOrder = await A.client.from("orders").delete().eq("id", orderId).select()
    assert.equal(delOrder.data?.length ?? 0, 0, "paid order cannot be deleted")

    const coupon = await admin.from("coupons").select("used_count").eq("code", "WELCOME10").single()
    assert.ok(coupon.data!.used_count >= 1)

    // exactly one tax invoice, gapless number, amounts match the payment, own-only
    const inv = await A.client.from("invoices").select("*").eq("payment_id", paymentId)
    assert.equal(inv.data?.length, 1, "capture twice still issues one invoice")
    const i = inv.data![0]!
    assert.match(i.invoice_no, /^TV\/\d{4}-\d{2}\/\d{6}$/)
    assert.equal(i.total_paise, i.taxable_paise + i.tax_paise)
    assert.equal(i.tax_rate_bp, 1800)
    assert.equal(i.description, "Residential Vastu Report")
    assert.equal((await B.client.from("invoices").select("id").eq("id", i.id)).data?.length, 0)
    assert.ok((await A.client.from("invoices").update({ description: "x" }).eq("id", i.id)).error, "no customer writes")
  })

  it("status machine + assignments: only the right staff move an order", async () => {
    const cust = await A.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "data_verification" })
    assert.ok(cust.error, "customer cannot move status")
    const skip = await STAFF.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "delivered" })
    assert.match(skip.error?.message ?? "", /invalid_order_transition/)
    const sys = await STAFF.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "awaiting_payment" })
    assert.ok(sys.error, "staff cannot rewind to a system status")

    // the work queue is visible to report generators, but moving needs a claim
    const queue = await RG.client.from("orders").select("id").eq("id", orderId)
    assert.equal(queue.data?.length, 1, "report generators see the queue")
    const noClaim = await RG.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "data_verification" })
    assert.ok(noClaim.error, "unclaimed order cannot be moved")
    const custClaim = await A.client.rpc("claim_order", { p_order: orderId })
    assert.ok(custClaim.error, "customers cannot claim")
    const claim = await RG.client.rpc("claim_order", { p_order: orderId })
    assert.ifError(claim.error)
    const taken = await RG2.client.rpc("claim_order", { p_order: orderId })
    assert.match(taken.error?.message ?? "", /already_assigned/)
    const rg2Move = await RG2.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "data_verification" })
    assert.ok(rg2Move.error, "another generator cannot move it")

    // the assigned generator may set and correct the property location while preparing; nobody else, and not later
    const place = (client: typeof RG.client, p_latitude: number) => client.rpc("set_property_location", { p_order: orderId, p_latitude, p_longitude: 76.7 })
    assert.match((await place(RG.client, 30.1)).error?.message ?? "", /workspace_locked/) // still `paid`
    assert.ifError((await RG.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "data_verification" })).error)
    assert.match((await place(A.client, 30.1)).error?.message ?? "", /forbidden/) // the customer who owns it
    assert.match((await place(RG2.client, 30.1)).error?.message ?? "", /forbidden/)
    assert.match((await place(RG.client, 91)).error?.message ?? "", /invalid_location/)
    assert.ifError((await place(RG.client, 30.1)).error)
    assert.ifError((await place(RG.client, 30.2)).error)

    for (const s of ["report_preparation", "in_review"] as const) {
      const r = await RG.client.rpc("staff_set_order_status", { p_order: orderId, p_status: s, p_note: `to ${s}` })
      assert.ifError(r.error)
    }
    assert.match((await place(RG.client, 30.3)).error?.message ?? "", /workspace_locked/)
    const deliverRg = await RG.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "delivered" })
    assert.ok(deliverRg.error, "delivery is for consultants / admins")
    const noReport = await STAFF.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "delivered" })
    assert.match(noReport.error?.message ?? "", /report_missing/)

    const events = await admin.from("order_events").select("status, note").eq("order_id", orderId).eq("status", "in_review")
    assert.equal(events.data![0]!.note, "to in_review")
  })

  it("report versions: staff upload + publish; customer sees nothing before delivery", async () => {
    const stranger = await A.client.storage.from("reports").upload(`${orderId}/v1.pdf`, pdf, { contentType: "application/pdf" })
    assert.ok(stranger.error, "customers cannot write to the reports bucket")
    const rg2 = await RG2.client.storage.from("reports").upload(`${orderId}/v1.pdf`, pdf, { contentType: "application/pdf" })
    assert.ok(rg2.error, "unassigned generator cannot upload")

    const v1 = `${orderId}/v1.pdf`
    const v2 = `${orderId}/v2.pdf`
    for (const path of [v1, v2]) {
      const up = await RG.client.storage.from("reports").upload(path, pdf, { contentType: "application/pdf" })
      assert.ifError(up.error)
    }
    const wrong = await RG.client.rpc("publish_report_version", { p_order: orderId, p_path: `${randomUUID()}/x.pdf` })
    assert.match(wrong.error?.message ?? "", /invalid_path/)
    const denied = await RG2.client.rpc("publish_report_version", { p_order: orderId, p_path: v1 })
    assert.ok(denied.error)
    const r1 = await RG.client.rpc("publish_report_version", { p_order: orderId, p_path: v1, p_size: 13, p_pages: 2, p_notes: "first cut" })
    assert.ifError(r1.error)
    assert.equal(r1.data!.current_version, 1)
    const r2 = await RG.client.rpc("publish_report_version", { p_order: orderId, p_path: v2, p_size: 13, p_pages: 3 })
    assert.equal(r2.data!.current_version, 2)
    assert.equal(r2.data!.pdf_path, v2, "reports mirrors the newest version")
    const versions = await RG.client.from("report_versions").select("version").order("version")
    assert.ok(versions.data!.length >= 2)

    const hidden = await A.client.from("reports").select("id").eq("order_id", orderId)
    assert.equal(hidden.data?.length, 0, "undelivered report invisible to customer")
    const custVersions = await A.client.from("report_versions").select("id")
    assert.equal(custVersions.data?.length ?? 0, 0, "customers never see report versions")
    const hiddenFile = await A.client.storage.from("reports").createSignedUrl(v2, 60)
    assert.ok(hiddenFile.error)
  })

  it("delivery: consultant assigned by admin delivers; owner reads current PDF only; SMS is queued", async () => {
    const bogus = await STAFF.client.rpc("assign_order", { p_order: orderId, p_user: A.id, p_role: "consultant" })
    assert.match(bogus.error?.message ?? "", /user_lacks_role/)
    const selfAssign = await RG.client.rpc("assign_order", { p_order: orderId, p_user: RG.id, p_role: "report_generator" })
    assert.ok(selfAssign.error, "assigning is admin-only")
    const assign = await STAFF.client.rpc("assign_order", { p_order: orderId, p_user: CONS.id, p_role: "consultant" })
    assert.ifError(assign.error)

    const done = await CONS.client.rpc("staff_set_order_status", { p_order: orderId, p_status: "delivered" })
    assert.ifError(done.error)

    const visible = await A.client.from("reports").select("id, delivered_at, current_version, pdf_size_bytes").eq("order_id", orderId)
    assert.equal(visible.data?.length, 1)
    assert.ok(visible.data![0]!.delivered_at)
    assert.equal(visible.data![0]!.current_version, 2)
    const ok = await A.client.storage.from("reports").createSignedUrl(`${orderId}/v2.pdf`, 60)
    assert.ifError(ok.error)
    const old = await A.client.storage.from("reports").createSignedUrl(`${orderId}/v1.pdf`, 60)
    assert.ok(old.error, "superseded versions are staff-only")
    const bob = await B.client.storage.from("reports").createSignedUrl(`${orderId}/v2.pdf`, 60)
    assert.ok(bob.error)
    const bobRows = await B.client.from("reports").select("id")
    assert.equal(bobRows.data?.length, 0)

    // notification fan-out: in-app row + queued SMS
    const notif = await A.client.from("notifications").select("id").eq("kind", "order_delivered")
    assert.equal(notif.data?.length, 1)
    const custQueue = await A.client.from("notification_deliveries").select("id")
    assert.ok(custQueue.error || custQueue.data!.length === 0, "customers cannot read the delivery queue")
    const custClaim = await A.client.rpc("claim_notification_deliveries", { p_channel: "sms" })
    assert.ok(custClaim.error, "claiming is service-role only")

    const claimed = await admin.rpc("claim_notification_deliveries", { p_channel: "sms", p_limit: 50 })
    assert.ifError(claimed.error)
    const mine = claimed.data!.find((d) => d.notification_id === notif.data![0]!.id)
    assert.ok(mine, "delivered report queued an SMS")
    assert.equal(mine!.attempts, 1)
    const reclaim = await admin.rpc("claim_notification_deliveries", { p_channel: "sms", p_limit: 50 })
    assert.ok(!reclaim.data!.some((d) => d.delivery_id === mine!.delivery_id), "a claimed delivery is not handed out twice")
    for (const d of claimed.data!) await admin.rpc("complete_notification_delivery", { p_id: d.delivery_id, p_ok: true })
    const sent = await admin.from("notification_deliveries").select("status").eq("id", mine!.delivery_id).single()
    assert.equal(sent.data!.status, "sent")
  })

  it("opt-out preferences suppress channel deliveries", async () => {
    const pref = await B.client.from("notification_preferences").insert({ user_id: B.id, kind: "*", channel: "sms", enabled: false })
    assert.ifError(pref.error)
    const before = await admin.from("notification_deliveries").select("id", { count: "exact", head: true })
    const n = await admin.rpc("notify_user", {
      p_user: B.id, p_kind: "test", p_title: "t", p_channels: ["sms"],
    } as never)
    assert.ifError(n.error)
    const after = await admin.from("notification_deliveries").select("id", { count: "exact", head: true })
    assert.equal(after.count, before.count, "muted channel creates no delivery")
    const feed = await B.client.from("notifications").select("id").eq("kind", "test")
    assert.equal(feed.data?.length, 1, "in-app feed is unaffected")
  })

  it("questions: per-product quota, ownership, staff-only replies, assignee notifications", async () => {
    const { data: rep } = await admin.from("reports").select("id").eq("order_id", orderId).single()
    const bob = await B.client.from("questions").insert({ report_id: rep!.id, body: "hi" })
    assert.ok(bob.error, "cannot ask on someone else's report")

    const q1 = await A.client.from("questions").insert({ report_id: rep!.id, body: "Is the kitchen fine?" }).select().single()
    assert.ifError(q1.error)
    const q2 = await A.client.from("questions").insert({ report_id: rep!.id, body: "Another?" })
    assert.match(q2.error?.message ?? "", /free_question_limit_reached/)

    const staffNotes = await admin.from("notifications").select("user_id").eq("kind", "question_new")
    const notified = new Set(staffNotes.data!.map((n) => n.user_id))
    assert.ok(notified.has(RG.id) && notified.has(CONS.id), "both assignees are notified")

    const selfReply = await A.client.from("question_replies").insert({ question_id: q1.data!.id, body: "self" })
    assert.ok(selfReply.error, "customers cannot reply")
    const rg2Reply = await RG2.client.from("question_replies").insert({ question_id: q1.data!.id, body: "not mine" })
    assert.ok(rg2Reply.error, "unassigned staff cannot reply")
    const reply = await CONS.client.from("question_replies").insert({ question_id: q1.data!.id, body: "Kitchen in SE is fine." })
    assert.ifError(reply.error)

    const q = await A.client.from("questions").select("status").eq("id", q1.data!.id).single()
    assert.equal(q.data!.status, "answered")
    const seen = await A.client.from("question_replies").select("body").eq("question_id", q1.data!.id)
    assert.equal(seen.data?.length, 1)
    const bobSees = await B.client.from("question_replies").select("id")
    assert.equal(bobSees.data?.length, 0)
    const note = await A.client.from("notifications").select("kind").eq("kind", "question_reply")
    assert.equal(note.data?.length, 1)
  })
})

describe("consultations", () => {
  let slot: string
  let bookingId: string
  let refundablePayment: string

  it("lists slots and rejects client-invented ones", async () => {
    const day = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10)
    const { data, error } = await A.client.rpc("available_slots", { p_consultant: consultantId, p_date: day })
    assert.ifError(error)
    assert.equal(data!.length, 9)
    slot = data![0]!.slot_start

    const odd = new Date(new Date(slot).getTime() + 17 * 60_000).toISOString()
    const bad = await A.client.rpc("create_booking", { p_consultant: consultantId, p_starts_at: odd })
    assert.match(bad.error?.message ?? "", /slot_not_offered/)
    const past = await A.client.rpc("create_booking", { p_consultant: consultantId, p_starts_at: new Date(Date.now() - 3600_000).toISOString() })
    assert.match(past.error?.message ?? "", /slot_out_of_range/)
  })

  it("prevents direct writes and double booking", async () => {
    const direct = await A.client.from("bookings").insert({
      user_id: A.id, consultant_id: consultantId, starts_at: slot, ends_at: slot, fee_paise: 0,
    } as never)
    assert.ok(direct.error, "no direct inserts")

    const a = await A.client.rpc("create_booking", { p_consultant: consultantId, p_starts_at: slot })
    assert.ifError(a.error)
    bookingId = a.data!.id
    assert.equal(a.data!.status, "pending_payment")
    assert.equal(a.data!.fee_paise, 150000)

    const again = await A.client.rpc("create_booking", { p_consultant: consultantId, p_starts_at: slot })
    assert.equal(again.data!.id, bookingId, "same user re-taking a hold gets it back")

    const b = await B.client.rpc("create_booking", { p_consultant: consultantId, p_starts_at: slot })
    assert.match(b.error?.message ?? "", /slot_taken/)

    const day = slot.slice(0, 10)
    const free = await B.client.rpc("available_slots", { p_consultant: consultantId, p_date: day })
    assert.ok(!free.data!.some((s) => new Date(s.slot_start).getTime() === new Date(slot).getTime()), "held slot not offered")

    const busy = await B.client.from("busy_slots").select("*").eq("consultant_id", consultantId)
    assert.ok(busy.data!.length >= 1)
    assert.ok(!JSON.stringify(busy.data).includes(A.id), "busy_slots leaks no customer identity")
    const peek = await B.client.from("bookings").select("id")
    assert.equal(peek.data?.length, 0)
  })

  it("pay -> confirmed; cancel frees slot", async () => {
    const pay = await A.client.rpc("create_payment", { p_purpose: "consultation", p_ref: bookingId })
    assert.ifError(pay.error)
    assert.equal(pay.data!.amount_paise, 150000)
    assert.equal(pay.data!.tax_paise, 22881) // 150000 - round(150000 / 1.18)
    refundablePayment = pay.data!.id
    const bobPay = await B.client.rpc("create_payment", { p_purpose: "consultation", p_ref: bookingId })
    assert.ok(bobPay.error, "cannot pay for someone else's booking")

    const cap = await admin.rpc("mark_payment_paid", { p_payment: pay.data!.id })
    assert.ifError(cap.error)
    const b = await A.client.from("bookings").select("status, confirmed_at").eq("id", bookingId).single()
    assert.equal(b.data!.status, "confirmed")
    assert.ok(b.data!.confirmed_at)

    const bobCancel = await B.client.rpc("cancel_booking", { p_booking: bookingId })
    assert.ok(bobCancel.error)
    const cancel = await A.client.rpc("cancel_booking", { p_booking: bookingId })
    assert.ifError(cancel.error)
    const free = await B.client.rpc("create_booking", { p_consultant: consultantId, p_starts_at: slot })
    assert.ifError(free.error)
  })

  it("expired holds are released by the housekeeping job", async () => {
    await admin.from("bookings").update({ hold_expires_at: new Date(Date.now() - 60_000).toISOString() }).eq("user_id", B.id).eq("status", "pending_payment")
    const noAccess = await A.client.rpc("release_expired_holds")
    assert.ok(noAccess.error, "not callable by users")
    const n = await admin.rpc("release_expired_holds")
    assert.ifError(n.error)
    assert.ok((n.data ?? 0) >= 1)
    const left = await admin.from("bookings").select("id").eq("user_id", B.id).eq("status", "pending_payment")
    assert.equal(left.data?.length, 0)
  })

  it("refunds: admin-only request, partial then full, idempotent completion", async () => {
    const asCustomer = await A.client.rpc("request_refund", { p_payment: refundablePayment, p_amount: 1 })
    assert.ok(asCustomer.error)
    const over = await STAFF.client.rpc("request_refund", { p_payment: refundablePayment, p_amount: 150001 })
    assert.match(over.error?.message ?? "", /refund_amount_invalid/)

    const r1 = await STAFF.client.rpc("request_refund", { p_payment: refundablePayment, p_amount: 50000, p_reason: "late" })
    assert.ifError(r1.error)
    assert.equal(r1.data!.status, "pending")
    const sneaky = await STAFF.client.rpc("complete_refund", { p_refund: r1.data!.id })
    assert.ok(sneaky.error, "completion is service-role only")
    const c1 = await admin.rpc("complete_refund", { p_refund: r1.data!.id, p_provider_refund_id: `rf_${run}_1` })
    assert.ifError(c1.error)
    const again = await admin.rpc("complete_refund", { p_refund: r1.data!.id })
    assert.equal(again.data!.status, "succeeded", "idempotent")
    let p = await admin.from("payments").select("status").eq("id", refundablePayment).single()
    assert.equal(p.data!.status, "paid", "partial refund keeps the payment paid")

    const tooMuch = await STAFF.client.rpc("request_refund", { p_payment: refundablePayment, p_amount: 100001 })
    assert.match(tooMuch.error?.message ?? "", /refund_amount_invalid/)
    const r2 = await admin.rpc("request_refund", { p_payment: refundablePayment, p_amount: 100000 })
    assert.ifError(r2.error)
    const c2 = await admin.rpc("complete_refund", { p_refund: r2.data!.id, p_provider_refund_id: `rf_${run}_2` })
    assert.ifError(c2.error)
    p = await admin.from("payments").select("status").eq("id", refundablePayment).single()
    assert.equal(p.data!.status, "refunded")

    const mine = await A.client.from("refunds").select("id").eq("payment_id", refundablePayment)
    assert.equal(mine.data?.length, 2, "customer sees own refunds")
    const bobs = await B.client.from("refunds").select("id")
    assert.equal(bobs.data?.length, 0)
  })

  it("completion + reviews: consultant finishes, customer reviews once, rating aggregates", async () => {
    await admin.from("consultants").update({ profile_id: CONS.id }).eq("id", consultantId)
    const before = await admin.from("consultants").select("review_count, consultations_count").eq("id", consultantId).single()

    // a fresh paid booking, then shift it into the past
    const day = new Date(Date.now() + 4 * 86400_000).toISOString().slice(0, 10)
    const { data: slots } = await A.client.rpc("available_slots", { p_consultant: consultantId, p_date: day })
    const bk = await A.client.rpc("create_booking", { p_consultant: consultantId, p_starts_at: slots![1]!.slot_start })
    assert.ifError(bk.error)
    const pay = await A.client.rpc("create_payment", { p_purpose: "consultation", p_ref: bk.data!.id })
    await admin.rpc("mark_payment_paid", { p_payment: pay.data!.id })

    const early = await CONS.client.rpc("finish_booking", { p_booking: bk.data!.id, p_status: "completed" })
    assert.match(early.error?.message ?? "", /booking_not_finishable/, "cannot finish before it starts")
    const past = new Date(Date.now() - 2 * 3600_000)
    await admin.from("bookings").update({ starts_at: past.toISOString(), ends_at: new Date(past.getTime() + 3600_000).toISOString() }).eq("id", bk.data!.id)

    const custFinish = await A.client.rpc("finish_booking", { p_booking: bk.data!.id, p_status: "completed" })
    assert.ok(custFinish.error, "customers cannot complete their own session")
    const unreviewable = await A.client.rpc("submit_review", { p_booking: bk.data!.id, p_rating: 5 })
    assert.match(unreviewable.error?.message ?? "", /booking_not_reviewable/)
    const done = await CONS.client.rpc("finish_booking", { p_booking: bk.data!.id, p_status: "completed" })
    assert.ifError(done.error)
    assert.equal(done.data!.status, "completed")
    assert.ok(done.data!.completed_at)

    const badRating = await A.client.rpc("submit_review", { p_booking: bk.data!.id, p_rating: 9 })
    assert.ok(badRating.error)
    const bobReview = await B.client.rpc("submit_review", { p_booking: bk.data!.id, p_rating: 1 })
    assert.ok(bobReview.error, "only the customer of the session can review")
    const review = await A.client.rpc("submit_review", { p_booking: bk.data!.id, p_rating: 5, p_comment: "Very helpful" })
    assert.ifError(review.error)
    const dup = await A.client.rpc("submit_review", { p_booking: bk.data!.id, p_rating: 1 })
    assert.match(dup.error?.message ?? "", /already_reviewed/)

    const after = await admin.from("consultants").select("review_count, consultations_count, rating").eq("id", consultantId).single()
    assert.equal(after.data!.review_count, before.data!.review_count + 1)
    assert.equal(after.data!.consultations_count, before.data!.consultations_count + 1)

    const anon: Db = createClient<Database>(URL, ANON, opts)
    const pub = await anon.from("consultant_reviews").select("rating, comment").eq("consultant_id", consultantId)
    assert.ok(pub.data!.some((r) => r.comment === "Very helpful"), "reviews are public")
    const leak = await anon.from("consultant_reviews").select("user_id")
    assert.ok(leak.error, "reviewer identity is not exposed")
  })
})

describe("payment provider events", () => {
  it("records each provider event once", async () => {
    const id = `evt_${run}`
    const first = await admin.rpc("record_payment_event", { p_provider: "stub", p_event_id: id, p_type: "payment.captured", p_payload: { a: 1 } })
    assert.equal(first.data, true)
    const retry = await admin.rpc("record_payment_event", { p_provider: "stub", p_event_id: id, p_type: "payment.captured", p_payload: { a: 1 } })
    assert.equal(retry.data, false, "retried webhook is a no-op")
    const cust = await A.client.rpc("record_payment_event", { p_provider: "stub", p_event_id: "x", p_type: "x", p_payload: {} })
    assert.ok(cust.error, "service role only")
    const read = await A.client.from("payment_events").select("id")
    assert.ok(read.error || read.data!.length === 0)
  })
})

describe("account deletion", () => {
  it("is service-role only and refuses while work is in flight", async () => {
    const G = await makeUser("gina")
    cleanup.push(G.id)
    const o = await G.client.rpc("save_order_draft", { p_property_type: "residential", p_name: "Flat", p_city: "Pune" })
    assert.ifError(o.error)
    await completeOrder(G, o.data!.id)
    const pay = await G.client.rpc("create_payment", { p_purpose: "report_order", p_ref: o.data!.id })
    assert.ifError(pay.error)
    const own = await G.client.rpc("anonymise_user", { p_user: G.id })
    assert.ok(own.error, "customers cannot call it")
    const busy = await admin.rpc("anonymise_user", { p_user: G.id })
    assert.match(busy.error?.message ?? "", /account_has_active_work/)
  })

  it("erases personal data, keeps financial records, disables the login", async () => {
    const H = await makeUser("hana")
    cleanup.push(H.id)
    const o = await H.client.rpc("save_order_draft", { p_property_type: "residential", p_name: "Villa", p_city: "Goa" })
    assert.ifError(o.error)
    await completeOrder(H, o.data!.id)
    await H.client.from("notification_preferences").insert({ user_id: H.id, channel: "sms", enabled: false })
    await admin.auth.admin.updateUserById(H.id, { phone: "919999912345" })

    const res = await admin.rpc("anonymise_user", { p_user: H.id })
    assert.ifError(res.error)
    assert.equal((res.data as string[]).length, 4, "returns the storage objects to delete")
    assert.ok((res.data as string[]).every((p) => p.startsWith(`${H.id}/`)))

    const prof = await admin.from("profiles").select("phone, email, full_name").eq("id", H.id).single()
    assert.deepEqual(prof.data, { phone: null, email: null, full_name: "Deleted user" })
    assert.equal((await admin.from("order_files").select("id").eq("user_id", H.id)).data?.length, 0)
    assert.equal((await admin.from("notification_preferences").select("user_id").eq("user_id", H.id)).data?.length, 0)
    assert.equal((await admin.from("user_roles").select("role").eq("user_id", H.id)).data?.length, 0)
    const prop = await admin.from("properties").select("name, city").eq("user_id", H.id).single()
    assert.equal(prop.data!.name, "Deleted property")

    const login = await createClient<Database>(URL, ANON, opts).auth.signInWithPassword({
      email: `hana-${run}@test.local`, password: PW,
    })
    assert.ok(login.error, "login is gone")
    const again = await admin.rpc("anonymise_user", { p_user: H.id })
    assert.ifError(again.error)
  })
})

describe("realtime", () => {
  it("delivers own order changes, withholds other users' rows", async () => {
    const C = await makeUser("carol")
    const D = await makeUser("dave")
    const mine = await C.client.rpc("save_order_draft", { p_property_type: "industrial", p_name: "Factory", p_city: "Delhi" })
    const theirs = await D.client.rpc("save_order_draft", { p_property_type: "industrial", p_name: "Mill", p_city: "Pune" })
    assert.ifError(mine.error); assert.ifError(theirs.error)

    const got: string[] = []
    const ch = C.client.channel(`orders-${run}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders" }, (p) => got.push((p.new as { id: string }).id))
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("realtime subscribe timeout")), 10_000)
      ch.subscribe((s) => { if (s === "SUBSCRIBED") { clearTimeout(t); resolve() } })
    })
    await new Promise((r) => setTimeout(r, 1500)) // postgres_changes registration lags SUBSCRIBED

    await admin.from("orders").update({ amount_paise: 100 }).eq("id", theirs.data!.id)
    await admin.from("orders").update({ amount_paise: 200 }).eq("id", mine.data!.id)
    await new Promise((r) => setTimeout(r, 2500))
    await C.client.removeAllChannels()

    assert.deepEqual(got, [mine.data!.id])
  })
})

describe("optional compass", () => {
  it("pays with a floor plan only, then each direction can be added once", async () => {
    const E = await makeUser("erin")
    const draft = await E.client.rpc("save_order_draft", { p_property_type: "residential", p_name: "Flat", p_city: "Delhi" })
    assert.ifError(draft.error)
    const order = draft.data!.id
    const path = `${E.id}/${order}/plan.pdf`
    assert.ifError((await E.client.storage.from("order-files").upload(path, pdf, { contentType: "application/pdf" })).error)
    assert.ifError((await E.client.from("order_files").insert({ order_id: order, kind: "floor_plan", storage_path: path, file_name: "plan.pdf", mime_type: "application/pdf", size_bytes: 10 })).error)

    const payment = await E.client.rpc("create_payment", { p_purpose: "report_order", p_ref: order })
    assert.ifError(payment.error)
    assert.ifError((await admin.rpc("mark_payment_paid", { p_payment: payment.data!.id, p_provider_payment_id: `t-${run}`, p_method: "upi", p_raw: {} })).error)

    const save = (p_deg: number | null) => E.client.rpc("save_compass_heading", { p_order: order, p_slot: "center", p_deg: p_deg as number, p_cardinal: "NE" })
    assert.match((await save(400)).error?.message ?? "", /invalid_heading/)
    assert.ifError((await save(45)).error)
    assert.match((await save(50)).error?.message ?? "", /order_locked/)
    assert.match((await save(null)).error?.message ?? "", /order_locked/)

    const locate = (client: typeof E.client, p_latitude: number) => client.rpc("save_property_location", { p_order: order, p_latitude, p_longitude: 76.7 })
    assert.match((await locate(A.client, 30.6)).error?.message ?? "", /order_locked/) // someone else's order
    assert.match((await locate(E.client, 91)).error?.message ?? "", /invalid_location/)
    assert.ifError((await locate(E.client, 30.6)).error)
    assert.match((await locate(E.client, 31)).error?.message ?? "", /order_locked/)
  })
})
