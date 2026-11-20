#!/usr/bin/env node
// Test data for the dev Supabase project (service role, from the repo-root .env).
//
//   node scripts/dev-data.mjs up      create (re-creates from scratch if it already exists)
//   node scripts/dev-data.mjs down    remove everything this script created
//
// What you get
//   consultant login : 9000000002 (any 10-digit number works with DEV_OTP) -> Dr. Meera Sharma
//   report generator : 9000000003 -> created by this script with the report_generator role
//   admin            : 9000000001 -> created by this script with the admin role (admin app)
//   customer logins  : 9100000001 .. 9100000005 (Rahul, Priya, Karan, Neha, Siddharth)
//   report-generator queue: customers 9100000006-08 (two unclaimed paid orders, one already claimed and in
//   data verification, with real floor plans and compass photos)
//   orders, consultations (today / upcoming / past / cancelled), delivered reports, client questions,
//   notifications. Payouts, drafts and profile fields are added when the consultant-portal migration is applied.
//
// Refuses to run when APP_ENV=production. Tagged data: customer phones start with 91910000.

import { createRequire } from "node:module"
import zlib from "node:zlib"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const { createClient } = createRequire(path.join(root, "apps/consultant/"))("@supabase/supabase-js")
const env = { ...Object.fromEntries(fs.readFileSync(path.join(root, ".env"), "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim()] })), ...process.env }
if (env.APP_ENV === "production") throw new Error("Refusing to seed test data with APP_ENV=production")

const a = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const must = (label, { data, error }) => {
  if (error) throw new Error(`${label}: ${error.message}`)
  return data
}

const CONSULTANT_SLUG = "meera-sharma"
const CONSULTANT_PHONE = "919000000002"
const GENERATOR_PHONE = "919000000003"
const ADMIN_PHONE = "919000000001"
const TAG = "91910000"
const ist = (iso) => new Date(`${iso}+05:30`)
const mins = (d, n) => new Date(d.getTime() + n * 60_000)
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64")
const PDF = Buffer.from("%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n")

/** A drawn floor plan (rooms as outlines) so the image-plan path of the generator has something to work with. */
function planPng(w, h) {
  const px = Buffer.alloc(h * (w * 4 + 1), 255)
  const line = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * (w * 4 + 1) + 1 + x * 4; px[i] = 30; px[i + 1] = 30; px[i + 2] = 30; px[i + 3] = 255 } }
  const box = (x0, y0, x1, y1) => { line(x0, y0, x1, y0 + 2); line(x0, y1 - 2, x1, y1); line(x0, y0, x0 + 2, y1); line(x1 - 2, y0, x1, y1) }
  for (let y = 0; y < h; y++) px[y * (w * 4 + 1)] = 0 // filter byte
  box(40, 30, w - 40, h - 30); box(40, 30, w / 2, h / 2); box(w / 2, 30, w - 40, h / 2); box(40, h / 2, w - 40, h - 30)
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(px)), chunk("IEND", Buffer.alloc(0))])
}
const HOUSE_PLAN = fs.readFileSync(path.join(root, "scripts/fixtures/house-plan.pdf"))

// Orders for the report-generator queue (phones TAG+06..08). `files` become the customer's uploads.
const QUEUE = [
  { n: 6, name: "Anil Verma", type: "residential", prop: "Verma Residence", city: "Jaipur", state: "Rajasthan", addr: "Malviya Nagar", plans: ["pdf"], claimed: false },
  { n: 7, name: "Sunita Rao", type: "residential", prop: "Rao Villa", city: "Pune", state: "Maharashtra", addr: "Koregaon Park", plans: ["pdf", "png"], claimed: false },
  { n: 8, name: "Vikram Singh", type: "commercial", prop: "Singh Plaza", city: "New Delhi", state: "Delhi", addr: "Connaught Place", plans: ["png"], claimed: true },
]

const CLIENTS = [
  { n: 1, name: "Rahul Mehta", type: "residential", prop: "New Home", city: "Mohali", state: "Punjab", addr: "Sector 67" },
  { n: 2, name: "Priya Sharma", type: "residential", prop: "Apartment", city: "Chandigarh", state: "Chandigarh", addr: "Sector 35" },
  { n: 3, name: "Karan Malhotra", type: "industrial", prop: "Warehouse", city: "Ludhiana", state: "Punjab", addr: "Focal Point" },
  { n: 4, name: "Neha Kapoor", type: "residential", prop: "House", city: "Panchkula", state: "Haryana", addr: "Sector 12" },
  { n: 5, name: "Siddharth Jain", type: "commercial", prop: "Office", city: "Mohali", state: "Punjab", addr: "Phase 8" },
]

/** Does this table/column exist on the remote yet? (a HEAD request cannot tell, so read a row) */
async function has(table, column = "*") {
  const { error } = await a.from(table).select(column).limit(1)
  return !error
}

async function down() {
  const { data: profiles } = await a.from("profiles").select("id, phone").like("phone", `${TAG}%`)
  const ids = (profiles ?? []).map((p) => p.id)
  const { data: cons } = await a.from("consultants").select("id, profile_id").eq("slug", CONSULTANT_SLUG).single()

  if (ids.length) {
    const { data: orders } = await a.from("orders").select("id").in("user_id", ids)
    const orderIds = (orders ?? []).map((o) => o.id)
    const { data: reports } = orderIds.length ? await a.from("reports").select("id").in("order_id", orderIds) : { data: [] }
    const reportIds = (reports ?? []).map((r) => r.id)
    if (reportIds.length) {
      const { data: qs } = await a.from("questions").select("id").in("report_id", reportIds)
      const qIds = (qs ?? []).map((q) => q.id)
      if (qIds.length) await a.from("question_replies").delete().in("question_id", qIds)
      await a.from("questions").delete().in("report_id", reportIds)
      await a.from("reports").delete().in("id", reportIds)
    }
    if (orderIds.length) {
      if (await has("report_drafts")) await a.from("report_drafts").delete().in("order_id", orderIds)
      for (const o of orderIds) {
        const { data: objs } = await a.storage.from("reports").list(o)
        if (objs?.length) await a.storage.from("reports").remove(objs.map((f) => `${o}/${f.name}`))
      }
      const { data: files } = await a.from("order_files").select("storage_path").in("order_id", orderIds)
      if (files?.length) await a.storage.from("order-files").remove(files.map((f) => f.storage_path))
    }
    await a.from("notifications").delete().in("user_id", ids)
    // customers who paid through the app leave payments (+ invoices, refunds) that restrict deleting the order
    const { data: pays } = await a.from("payments").select("id").in("user_id", ids)
    const payIds = (pays ?? []).map((x) => x.id)
    if (payIds.length) {
      await a.from("refunds").delete().in("payment_id", payIds)
      await a.from("invoices").delete().in("payment_id", payIds)
      await a.from("payments").delete().in("id", payIds)
    }
    await a.from("bookings").delete().in("user_id", ids)
    if (orderIds.length) await a.from("orders").delete().in("id", orderIds)
    await a.from("properties").delete().in("user_id", ids)
    for (const id of ids) await a.auth.admin.deleteUser(id)
  }
  for (const phone of [GENERATOR_PHONE, ADMIN_PHONE]) {
    const { data: u } = await a.from("profiles").select("id").eq("phone", phone).maybeSingle()
    if (!u) continue
    await a.from("order_assignments").delete().eq("assigned_by", u.id)
    await a.from("notifications").delete().eq("user_id", u.id)
    await a.auth.admin.deleteUser(u.id) // test-only logins created by `up`; their role rows go with them
  }
  if (cons) {
    // the test consultant login (9000000002) only exists for testing, so its notifications go too
    await a.from("notifications").delete().eq("user_id", cons.profile_id ?? "00000000-0000-0000-0000-000000000000")
    if (await has("consultant_payouts")) await a.from("consultant_payouts").delete().eq("consultant_id", cons.id)
    await a.from("busy_slots").delete().eq("consultant_id", cons.id).is("booking_id", null)
    if (cons.profile_id) await a.from("user_roles").delete().eq("user_id", cons.profile_id).eq("role", "consultant")
    await a.from("consultants").update({ profile_id: null }).eq("id", cons.id)
  }
  console.log(`removed ${ids.length} test customers and their data; consultant unlinked`)
}

async function up() {
  await down()
  const { data: products } = await a.from("products").select("id, property_type").eq("kind", "report")
  const product = (t) => products.find((p) => p.property_type === t)?.id ?? products[0].id

  // --- consultant login -------------------------------------------------------------------------------
  let me = must("consultant profile", await a.from("profiles").select("id").eq("phone", CONSULTANT_PHONE).maybeSingle())
  if (!me) {
    // dev sign-in reuses an existing phone user, so creating the login here is safe
    const { data, error } = await a.auth.admin.createUser({ phone: CONSULTANT_PHONE, phone_confirm: true })
    if (error) throw new Error(`createUser ${CONSULTANT_PHONE}: ${error.message}`)
    me = { id: data.user.id }
  }
  must("consultant role", await a.from("user_roles").upsert({ user_id: me.id, role: "consultant" }))
  const cons = must("consultant", await a.from("consultants").update({ profile_id: me.id }).eq("slug", CONSULTANT_SLUG).select("id, fee_paise, duration_mins").single())
  if (await has("consultants", "languages")) {
    must("consultant fields", await a.from("consultants").update({ languages: ["English", "Hindi", "Punjabi"], is_verified: true, is_listed: true, payout_share_bp: 7000 }).eq("id", cons.id))
  }

  // --- customers, properties, orders ------------------------------------------------------------------
  const rows = []
  for (const c of CLIENTS) {
    const phone = `${TAG}${String(c.n).padStart(4, "0")}`
    const { data: u, error } = await a.auth.admin.createUser({ phone, phone_confirm: true })
    if (error) throw new Error(`createUser ${phone}: ${error.message}`)
    must("profile name", await a.from("profiles").update({ full_name: c.name }).eq("id", u.user.id))
    const prop = must("property", await a.from("properties").insert({ user_id: u.user.id, property_type: c.type, name: c.prop, city: c.city, state: c.state, address_line: c.addr }).select("id").single())
    const order = must("order", await a.from("orders").insert({ user_id: u.user.id, product_id: product(c.type), property_id: prop.id }).select("id").single())
    for (const s of ["awaiting_payment", "paid"]) must(`order ${s}`, await a.from("orders").update({ status: s }).eq("id", order.id))
    const filePath = `${u.user.id}/${order.id}/plan.png`
    must("upload plan", { error: (await a.storage.from("order-files").upload(filePath, PNG, { contentType: "image/png", upsert: true })).error })
    must("order file", await a.from("order_files").insert({ order_id: order.id, user_id: u.user.id, kind: "floor_plan", storage_path: filePath, file_name: "floor-plan.png", mime_type: "image/png", size_bytes: PNG.length }))
    rows.push({ ...c, userId: u.user.id, orderId: order.id })
  }
  const by = Object.fromEntries(rows.map((r) => [r.n, r]))

  // --- delivered reports (clients 1-3), assigned to the consultant --------------------------------------
  for (const n of [1, 2, 3]) {
    const r = by[n]
    must("assign", await a.from("order_assignments").insert({ order_id: r.orderId, user_id: me.id, role: "consultant" }))
    const path = `${r.orderId}/seed.pdf`
    must("upload pdf", { error: (await a.storage.from("reports").upload(path, PDF, { contentType: "application/pdf", upsert: true })).error })
    const rep = must("report", await a.from("reports").insert({ order_id: r.orderId, user_id: r.userId, title: r.prop }).select("id").single())
    must("version", await a.from("report_versions").insert({ report_id: rep.id, version: 1, pdf_path: path, pdf_size_bytes: PDF.length, page_count: 1 }))
    for (const s of ["data_verification", "report_preparation", "in_review", "delivered"]) must(`order ${s}`, await a.from("orders").update({ status: s }).eq("id", r.orderId))
    r.reportId = rep.id
  }

  // --- admin login (assigns staff in the admin app) ---
  {
    const { data: ad, error } = await a.auth.admin.createUser({ phone: ADMIN_PHONE, phone_confirm: true })
    if (error) throw new Error(`createUser ${ADMIN_PHONE}: ${error.message}`)
    must("admin name", await a.from("profiles").update({ full_name: "Test Admin" }).eq("id", ad.user.id))
    must("admin role", await a.from("user_roles").insert({ user_id: ad.user.id, role: "admin" }))
  }

  // --- report-generator login and its queue ---------------------------------------------------------------
  if (await has("report_workspaces")) {
    const { data: g, error: gErr } = await a.auth.admin.createUser({ phone: GENERATOR_PHONE, phone_confirm: true })
    if (gErr) throw new Error(`createUser ${GENERATOR_PHONE}: ${gErr.message}`)
    must("generator name", await a.from("profiles").update({ full_name: "Test Generator" }).eq("id", g.user.id))
    must("generator role", await a.from("user_roles").insert({ user_id: g.user.id, role: "report_generator" }))
    for (const c of QUEUE) {
      const u = must("queue customer", await a.auth.admin.createUser({ phone: `${TAG}${String(c.n).padStart(4, "0")}`, phone_confirm: true }).then(({ data, error }) => ({ data: data?.user, error })))
      must("queue name", await a.from("profiles").update({ full_name: c.name }).eq("id", u.id))
      const prop = must("queue property", await a.from("properties").insert({ user_id: u.id, property_type: c.type, name: c.prop, city: c.city, state: c.state, address_line: c.addr }).select("id").single())
      const order = must("queue order", await a.from("orders").insert({ user_id: u.id, product_id: product(c.type), property_id: prop.id }).select("id").single())
      for (const st of ["awaiting_payment", "paid"]) must(`queue order ${st}`, await a.from("orders").update({ status: st }).eq("id", order.id))
      const files = [
        ...c.plans.map((k, i) => ({ kind: "floor_plan", name: `floor-${i + 1}.${k}`, mime: k === "pdf" ? "application/pdf" : "image/png", body: k === "pdf" ? HOUSE_PLAN : planPng(900, 640) })),
        { kind: "compass_entrance", name: "entrance.png", mime: "image/png", body: planPng(400, 300) },
        { kind: "compass_center", name: "center.png", mime: "image/png", body: planPng(400, 300) },
        { kind: "compass_last_wall", name: "last-wall.png", mime: "image/png", body: planPng(400, 300) },
      ]
      for (const f of files) {
        const filePath = `${u.id}/${order.id}/${f.kind}-${f.name}`
        must("queue upload", { error: (await a.storage.from("order-files").upload(filePath, f.body, { contentType: f.mime, upsert: true })).error })
        must("queue file", await a.from("order_files").insert({ order_id: order.id, user_id: u.id, kind: f.kind, storage_path: filePath, file_name: f.name, mime_type: f.mime, size_bytes: f.body.length }))
      }
      if (c.claimed) {
        must("claim", await a.from("order_assignments").insert([{ order_id: order.id, user_id: g.user.id, role: "report_generator" }, { order_id: order.id, user_id: me.id, role: "consultant" }]))
        must("verification", await a.from("orders").update({ status: "data_verification" }).eq("id", order.id))
      }
    }
  } else {
    console.log("skipped the report-generator queue: apply the report-generator migration (supabase db push), then run `up` again")
  }

  // clients 4 and 5 have paid orders still waiting for a report ("Reports in Progress")
  for (const n of [4, 5]) must("assign", await a.from("order_assignments").insert({ order_id: by[n].orderId, user_id: me.id, role: "consultant" }))

  // --- client questions: 1 and 2 waiting, 3 answered -----------------------------------------------------
  must("q1", await a.from("questions").insert({ report_id: by[1].reportId, user_id: by[1].userId, body: "Is the kitchen location fine or do I need remedies?" }))
  must("q2", await a.from("questions").insert({ report_id: by[2].reportId, user_id: by[2].userId, body: "Can we place the pooja room in the south-west corner?" }))
  const q3 = must("q3", await a.from("questions").insert({ report_id: by[3].reportId, user_id: by[3].userId, body: "Which direction should the loading dock face?" }).select("id").single())
  must("reply", await a.from("question_replies").insert({ question_id: q3.id, author_id: me.id, body: "North or east works best. Keep the dock door unobstructed and add a green buffer on the west side." }))

  // --- consultations --------------------------------------------------------------------------------------
  const now = new Date()
  const meet = (s) => `https://meet.google.com/${s}`
  const fee = cons.fee_paise
  const book = async (r, start, status, extra = {}) =>
    must("booking", await a.from("bookings").insert({
      user_id: r.userId, consultant_id: cons.id, order_id: r.orderId, starts_at: start.toISOString(), ends_at: mins(start, cons.duration_mins).toISOString(),
      status, fee_paise: fee, ...extra,
    }).select("id").single())

  const started = mins(now, -10)
  const live = await book(by[1], started, "confirmed", { meet_url: meet("rhl-mhta-001"), confirmed_at: now.toISOString() })
  await book(by[2], mins(now, 120), "confirmed", { meet_url: meet("pry-shrm-002"), confirmed_at: now.toISOString() })
  await book(by[3], ist(`${new Date(now.getTime() + 864e5 + 19800e3).toISOString().slice(0, 10)}T10:00:00`), "confirmed", { meet_url: meet("krn-mlht-003"), confirmed_at: now.toISOString() })
  await book(by[4], ist(`${new Date(now.getTime() + 3 * 864e5 + 19800e3).toISOString().slice(0, 10)}T11:00:00`), "confirmed", { confirmed_at: now.toISOString() })
  await book(by[5], ist(`${new Date(now.getTime() + 5 * 864e5 + 19800e3).toISOString().slice(0, 10)}T15:00:00`), "confirmed", { confirmed_at: now.toISOString() })
  await book(by[4], ist("2026-11-09T10:00:00"), "cancelled", { cancelled_at: ist("2026-11-08T09:00:00").toISOString() })

  // Completed sessions drive the earnings screen (this month and the five before).
  const done = [
    ["2026-06-18T11:00:00", 5], ["2026-07-06T11:00:00", 4], ["2026-07-21T14:00:00", 2], ["2026-08-04T10:00:00", 1], ["2026-08-25T15:00:00", 3],
    ["2026-09-03T11:00:00", 5], ["2026-09-15T12:00:00", 4], ["2026-09-28T16:00:00", 2], ["2026-10-02T10:00:00", 1], ["2026-10-09T11:00:00", 3],
    ["2026-10-19T14:00:00", 5], ["2026-10-27T15:00:00", 4], ["2026-11-03T11:00:00", 1], ["2026-11-10T14:00:00", 2],
  ]
  for (const [when, n] of done) await book(by[n], ist(when), "completed", { confirmed_at: ist(when).toISOString(), completed_at: mins(ist(when), 60).toISOString() })

  // --- notifications for the consultant ------------------------------------------------------------------
  must("notifications", await a.from("notifications").insert([
    { user_id: me.id, kind: "booking_new", title: "New consultation booked", body: "Priya Sharma booked a session.", data: { seed: true, booking_id: live.id } },
    { user_id: me.id, kind: "payment_received", title: "Payment received", body: "₹1,500 received for consultation with Neha Kapoor.", data: { seed: true } },
    { user_id: me.id, kind: "system_update", title: "System update", body: "Your profile has been verified and is now visible to clients.", data: { seed: true } },
  ]))

  // --- payouts (needs the consultant-portal migration) -----------------------------------------------------
  if (await has("consultant_payouts")) {
    must("payouts", await a.from("consultant_payouts").insert([
      { consultant_id: cons.id, period_month: "2026-08-01", amount_paise: Math.floor(2 * fee * 0.7), status: "completed", paid_at: ist("2026-09-05T12:00:00").toISOString(), reference: "NEFT-AUG" },
      { consultant_id: cons.id, period_month: "2026-09-01", amount_paise: Math.floor(3 * fee * 0.7), status: "completed", paid_at: ist("2026-10-05T12:00:00").toISOString(), reference: "NEFT-SEP" },
      { consultant_id: cons.id, period_month: "2026-10-01", amount_paise: Math.floor(4 * fee * 0.7), status: "completed", paid_at: ist("2026-11-05T12:00:00").toISOString(), reference: "NEFT-OCT" },
      { consultant_id: cons.id, period_month: "2026-11-01", amount_paise: Math.floor(2 * fee * 0.7), status: "pending" },
    ]))
  } else {
    console.log("skipped payouts / profile fields: apply the consultant-portal migration (supabase db push), then run `up` again")
  }

  console.log("done.\n  consultant portal : sign in with 9000000002 (Dr. Meera Sharma)\n  report generator  : sign in with 9000000003 (queue: Verma, Rao; claimed: Singh)\n  customer app      : 9100000001..5 (Rahul, Priya, Karan, Neha, Siddharth); dev OTP from .env")
}

const cmd = process.argv[2]
if (cmd === "up") await up()
else if (cmd === "down") await down()
else console.log("usage: node scripts/dev-data.mjs up|down")
