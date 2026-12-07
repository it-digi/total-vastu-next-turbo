#!/usr/bin/env node
// End-to-end test of the report pipeline across the customer, report-generator and consultant apps.
//
//   node scripts/e2e/report-flow.mjs            build the four apps, start them, run the flow, stop them
//   E2E_SKIP_BUILD=1 node scripts/e2e/report-flow.mjs   reuse the previous build in .next-e2e
//   E2E_KEEP=1 ...                              leave the apps running afterwards (ports 4001/4003/4004/4005)
//   E2E_HEADED=1 ...                            watch the browser
//
// Runs against the LOCAL Supabase stack only (`supabase start`, migrations applied). Never touches the remote
// project: the keys come from `supabase status`, and the script refuses anything but localhost.
//
// The story (every step asserts both the UI and the database):
//   1. a customer account is refused by the generator app (role check)
//   2. the generator sees the queue, claims an order, draws the plan, verifies, submits it for review
//   3. a two-floor order is blocked until both floors are complete, then submitted as one merged PDF
//   4. a new customer places an order through the real upload screens; the admin app lists it, assigns a generator, manages roles
//   5. delivery is direct (no consultant approval): the customer downloads the PDF straight away
//   6. a consultant sees NOTHING until the customer books and pays for a consultation; then the report + PDF appear

import { createRequire } from "node:module"
import { spawn, spawnSync, execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const require = createRequire(path.join(root, "apps/consultant/"))
const { createClient } = require("@supabase/supabase-js")
const { chromium } = createRequire(path.join(root, "package.json"))("playwright-core")
const { PDFDocument } = createRequire(path.join(root, "apps/report-generator/"))("pdf-lib")

// ---- local stack -------------------------------------------------------------------------------------------
const statusOut = execFileSync("supabase", ["status", "-o", "json"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
const status = JSON.parse(statusOut.slice(statusOut.indexOf("{"), statusOut.lastIndexOf("}") + 1))
const API = status.API_URL
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API)) throw new Error(`Refusing to run against ${API}`)
const LOCAL = {
  NEXT_PUBLIC_SUPABASE_URL: API,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: status.SECRET_KEY,
  APP_ENV: "development",
  DEV_OTP: "123456",
}
const admin = createClient(API, LOCAL.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })

const APPS = [
  { name: "customer", dir: "apps/customer", port: 4001 },
  { name: "report-generator", dir: "apps/report-generator", port: 4003 },
  { name: "consultant", dir: "apps/consultant", port: 4004 },
  { name: "admin", dir: "apps/admin", port: 4005 },
]
const URLS = { customer: "http://localhost:4001", generator: "http://localhost:4003", consultant: "http://localhost:4004", admin: "http://localhost:4005" }
const OUT = path.join(root, "scripts/e2e/out")
fs.mkdirSync(OUT, { recursive: true })

const startedAt = new Date().toISOString() // earlier runs leave notifications on the seeded consultant
const sessions = []
const children = []
const stopAll = () => children.forEach((c) => c.kill("SIGTERM"))
process.on("exit", stopAll)
process.on("SIGINT", () => process.exit(130))

let step = 0
const log = (m) => console.log(`\n[${String(++step).padStart(2, "0")}] ${m}`)
const ok = (m) => console.log(`    ✔ ${m}`)

// Invoices are immutable (trigger), so a customer who paid through the UI cannot be cleaned up through the API.
// Local database only: drop them with the trigger off, in one transaction, before dev-data removes the customers.
function purgeTestInvoices() {
  spawnSync("psql", [status.DB_URL, "-q", "-c",
    "begin; alter table public.invoices disable trigger invoices_no_change; " +
    "delete from public.invoices where payment_id in (select id from public.payments where user_id in (select id from public.profiles where phone like '9191%')); " +
    "alter table public.invoices enable trigger invoices_no_change; commit;"], { encoding: "utf8" })
}

// ---- setup -------------------------------------------------------------------------------------------------
async function setup() {
  const probe = await admin.from("report_workspaces").select("order_id").limit(1)
  if (probe.error) throw new Error(`Local DB lacks the report-generator migration (${probe.error.message}). Run: supabase migration up --local`)

  purgeTestInvoices() // heal a previous run that died before its cleanup
  log("seeding test data into the local database")
  const seed = spawnSync("node", ["scripts/dev-data.mjs", "up"], { cwd: root, env: { ...process.env, ...LOCAL }, encoding: "utf8" })
  if (seed.status !== 0) throw new Error(`dev-data failed:\n${seed.stdout}\n${seed.stderr}`)
  ok("customers 9100000001-08, generator 9000000003, consultant 9000000002")

  for (const app of APPS) {
    const env = { ...process.env, ...LOCAL, NEXT_DIST_DIR: ".next-e2e", PORT: String(app.port) }
    if (!process.env.E2E_SKIP_BUILD) {
      log(`building ${app.name}`)
      const build = () => spawnSync("pnpm", ["exec", "next", "build"], { cwd: path.join(root, app.dir), env, encoding: "utf8" })
      let b = build()
      // `next build` stops once with an advisory about the installed Next.js version ("retry the same command"); the retry builds.
      if (b.status !== 0 && /SecurityFatalError/.test(b.stdout + b.stderr)) b = build()
      if (b.status !== 0) throw new Error(`build of ${app.name} failed:\n${b.stdout.slice(-2500)}\n${b.stderr.slice(-1500)}`)
    }
    const child = spawn("node", ["../../packages/env/next.js", "start"], { cwd: path.join(root, app.dir), env, stdio: ["ignore", "pipe", "pipe"] })
    child.stderr.on("data", (d) => process.env.E2E_VERBOSE && process.stderr.write(`[${app.name}] ${d}`))
    children.push(child)
  }
  for (const app of APPS) await waitFor(`http://localhost:${app.port}/sign-in`)
  ok("customer :4001, generator :4003, consultant :4004, admin :4005 are up")
}

async function waitFor(url, ms = 90_000) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    try {
      if ((await fetch(url, { redirect: "manual" })).status < 500) return
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`${url} did not come up`)
}

// ---- browser helpers ---------------------------------------------------------------------------------------
async function newSession(browser, label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  sessions.push({ label, page })
  page.on("pageerror", (e) => console.log(`    [${label} pageerror]`, e.message.slice(0, 200)))
  page.on("console", (m) => m.type() === "error" && console.log(`    [${label} console.error]`, m.text().slice(0, 200)))
  return { ctx, page }
}

// A number that is not staff in this portal is refused before any code is sent.
async function signInRefused(page, base, phone) {
  await page.goto(`${base}/sign-in`)
  await page.getByPlaceholder("Enter phone number").fill(phone)
  await page.waitForLoadState("networkidle")
  await page.getByRole("button", { name: "Send verification code" }).click()
  await page.getByText("isn't registered for this portal").waitFor()
  assert.doesNotMatch(page.url(), /verify/)
}

async function signIn(page, base, phone) {
  await page.goto(`${base}/sign-in`)
  await page.getByPlaceholder("Enter phone number").fill(phone)
  await page.waitForLoadState("networkidle")
  await page.getByRole("button", { name: "Send verification code" }).click()
  await page.waitForURL(/verify/)
  for (let i = 0; i < 6; i++) await page.getByLabel(`Digit ${i + 1}`).fill("123456"[i])
  await page.getByRole("button", { name: /verify/i }).first().click()
  await page.waitForURL((u) => !/sign-in/.test(u.pathname))
}

const body = async (page) => (await page.locator("body").innerText()).replace(/\s+/g, " ")
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) })
const orderRow = async (phoneTail) => {
  const { data: p } = await admin.from("profiles").select("id").eq("phone", `9191000000${phoneTail}`).single()
  const { data: o } = await admin.from("orders").select("id, order_number, status").eq("user_id", p.id).single()
  return { userId: p.id, ...o }
}
const orderStatus = async (id) => (await admin.from("orders").select("status").eq("id", id).single()).data.status

async function planReady(page) {
  await page.getByText("Loading the floor plan…").waitFor({ state: "hidden" })
  await page.getByText("Loading the floor plan…").waitFor({ state: "detached" }).catch(() => {})
}

/** Draw the minimum a floor needs: confirm the plot, north-up orientation. */
async function completeFloor(page) {
  await page.getByRole("button", { name: "1. Geometry & Rooms" }).click()
  await planReady(page)
  // Room marking is commented out in the editor.
  // await page.getByRole("button", { name: /Mark Rooms/ }).click()
  // await page.getByRole("button", { name: /Preset Standard Rooms/ }).click()
  await page.getByTitle(/Proceed to Satellite/).first().click() // confirms the plot and moves on
  await page.getByRole("button", { name: "3. Zones & Balance" }).click()
  await page.getByRole("button", { name: /Use 0° true north/ }).click()
  await page.getByText("Total area").waitFor()
}

async function savedNow(page) {
  await page.getByText("All changes saved").waitFor({ timeout: 20_000 })
}

async function pdfPages(storagePath) {
  const { data, error } = await admin.storage.from("reports").download(storagePath)
  assert.ifError(error)
  const bytes = Buffer.from(await data.arrayBuffer())
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", "stored file is a PDF")
  return { bytes: bytes.length, pages: (await PDFDocument.load(bytes)).getPageCount() }
}

/** What every browser tab showed at the moment of failure (screenshots land in scripts/e2e/out). */
async function dumpSessions() {
  for (const { label, page } of sessions) {
    try {
      await page.screenshot({ path: path.join(OUT, `FAIL-${label}.png`) })
      console.error(`\n[${label}] ${page.url()}\n${(await body(page)).slice(0, 600)}`)
    } catch {}
  }
}

// ---- the flow ------------------------------------------------------------------------------------------------
async function main() {
  await setup()
  const browser = await chromium.launch({ executablePath: process.env.E2E_CHROME ?? "/usr/bin/google-chrome", headless: !process.env.E2E_HEADED, args: ["--no-sandbox"] })
  try {
    const verma = await orderRow("06")
    const rao = await orderRow("07")
    const singh = await orderRow("08")
    const gen = await newSession(browser, "generator")
    const g = gen.page

    log("generator app refuses a customer account")
    {
      const s = await newSession(browser, "customer-on-generator")
      await signInRefused(s.page, URLS.generator, "9100000001")
      await s.page.goto(`${URLS.generator}/tasks/${verma.id}`)
      await s.page.waitForURL(/sign-in/)
      await s.ctx.close()
      ok("a customer number gets no code, and a task URL still sends them to sign-in")
    }

    log("generator signs in and sees the queue")
    await signIn(g, URLS.generator, "9000000003")
    {
      const t = await body(g)
      assert.match(t, /Verma Residence/)
      assert.match(t, /Rao Villa/)
      assert.match(t, /Singh Plaza/)
      assert.match(t, /Available 4/) // Verma, Rao + the two seeded orders still waiting for a generator
      assert.match(t, /In progress 1/)
      ok("Verma, Rao, Neha, Siddharth available; Singh (already claimed) in progress")
      await shot(g, "01-queue")
    }

    log("claim Verma: order moves paid -> data_verification and is assigned")
    await g.locator("li", { hasText: "Verma Residence" }).getByRole("button", { name: /Claim/ }).click()
    await g.waitForURL(new RegExp(`/tasks/${verma.id}`))
    await planReady(g)
    assert.equal(await orderStatus(verma.id), "data_verification")
    const asg = await admin.from("order_assignments").select("role").eq("order_id", verma.id)
    assert.deepEqual(asg.data.map((a) => a.role), ["report_generator"])
    assert.match(await body(g), /Verifying data/)
    ok("status data_verification, assignment created, workspace loaded the customer's PDF plan")

    log("customer submission panel shows the property and the compass photos")
    await g.getByRole("button", { name: "Customer" }).click()
    const panel = g.getByRole("complementary", { name: "Customer submission" })
    await panel.getByText("Anil Verma").waitFor()
    await panel.getByText("Malviya Nagar, Jaipur, Rajasthan").waitFor()
    assert.equal(await panel.locator("img").count(), 3)
    await panel.locator("img").first().evaluate((img) => img.decode())
    assert.ok(await panel.locator("img").first().evaluate((img) => img.naturalWidth > 0), "compass photo loads (signed URL works)")
    await shot(g, "02-customer-panel")
    await panel.getByRole("button", { name: "Close" }).click()
    ok("3 compass photos load from private storage")

    log("draw the plan, set orientation; autosave writes it to the database")
    await completeFloor(g)
    await savedNow(g)
    {
      const { data } = await admin.from("report_workspaces").select("floor_key, geometry").eq("order_id", verma.id)
      assert.equal(data.length, 1)
      // assert.ok(data[0].geometry.rooms.length >= 4, "rooms saved") // room marking commented out
      assert.equal(data[0].geometry.isPlotConfirmed, true)
      assert.equal(data[0].geometry.upBearing, 0)
    }
    ok("report_workspaces row has a confirmed plot and bearing")

    log("reload: the workspace comes back from the server")
    await g.reload()
    await planReady(g)
    await g.getByRole("button", { name: "3. Zones & Balance" }).click()
    await g.getByText("Total area").waitFor()
    ok("analysis is back after a reload (no browser-local state involved)")

    log("submit is not offered before verification is confirmed")
    assert.equal(await g.getByRole("button", { name: "Deliver report" }).count(), 0)
    await g.getByRole("button", { name: "Data verified — start report" }).click()
    await g.getByText("Preparing report").first().waitFor()
    assert.equal(await orderStatus(verma.id), "report_preparation")
    ok("data_verification -> report_preparation")

    log("deliver Verma (builds the real PDF in the browser, uploads, publishes): no consultant step")
    await g.getByRole("button", { name: "Deliver report" }).click()
    const dlg = g.getByRole("dialog", { name: "Deliver report" })
    await dlg.getByText("Floor 1").waitFor()
    assert.equal(await dlg.getByRole("button", { name: "Deliver report" }).isEnabled(), true)
    await dlg.getByRole("textbox").fill("Entrance faces east, plot is regular.")
    await shot(g, "03-submit-dialog")
    await dlg.getByRole("button", { name: "Deliver report" }).click()
    await dlg.waitFor({ state: "hidden", timeout: 180_000 })
    await g.getByText("This report has been delivered to the customer.").first().waitFor()
    assert.equal(await orderStatus(verma.id), "delivered")
    const rep1 = (await admin.from("reports").select("current_version, pdf_path, page_count, delivered_at, directions_summary, remedies").eq("order_id", verma.id).single()).data
    assert.equal(rep1.current_version, 1)
    assert.ok(rep1.delivered_at)
    const pdf1 = await pdfPages(rep1.pdf_path)
    assert.equal(pdf1.pages, rep1.page_count)
    assert.ok(pdf1.pages >= 5 && pdf1.bytes > 20_000, `report PDF looks real (${pdf1.pages} pages, ${pdf1.bytes} bytes)`)
    assert.equal(rep1.directions_summary.source, "report_generator")
    assert.equal(rep1.directions_summary.floors, 1)
    assert.ok(Array.isArray(rep1.directions_summary.directions))
    assert.deepEqual((await admin.from("order_events").select("status").eq("order_id", verma.id).order("id")).data.map((e) => e.status),
      ["awaiting_payment", "paid", "data_verification", "report_preparation", "delivered"])
    ok(`delivered directly, version 1, ${pdf1.pages}-page PDF in the reports bucket, structured summary stored, no review step in the audit trail`)
    // editing is now locked
    await g.getByRole("button", { name: "1. Geometry & Rooms" }).click()
    await g.getByRole("heading", { name: "Editing is locked" }).waitFor()
    await shot(g, "04-locked")
    ok("generator is locked out of editing once it is delivered")

    log("two-floor order (Rao): claim, the second floor is a PNG, delivery is blocked until both floors are done")
    await g.goto(URLS.generator)
    await g.locator("li", { hasText: "Rao Villa" }).getByRole("button", { name: /Claim/ }).click()
    await g.waitForURL(new RegExp(`/tasks/${rao.id}`))
    await planReady(g)
    await completeFloor(g) // floor 1 (PDF)
    await savedNow(g)
    await g.getByRole("button", { name: "Data verified — start report" }).click()
    await g.getByText("Preparing report").first().waitFor()
    await g.getByRole("button", { name: "Deliver report" }).click()
    {
      const d = g.getByRole("dialog", { name: "Deliver report" })
      await d.getByText("Not started").waitFor()
      assert.equal(await d.getByRole("button", { name: "Deliver report" }).isDisabled(), true)
      await shot(g, "05-submit-blocked")
      await d.getByRole("button", { name: "Open" }).click() // jumps to the unfinished floor
    }
    await planReady(g)
    assert.match(await g.locator("header").innerText(), /Floor 2/)
    await completeFloor(g) // floor 2 (PNG)
    await savedNow(g)
    assert.equal((await admin.from("report_workspaces").select("floor_key").eq("order_id", rao.id)).data.length, 2)
    await g.getByRole("button", { name: "Deliver report" }).click()
    {
      const d = g.getByRole("dialog", { name: "Deliver report" })
      await d.getByText("Floor 2").waitFor()
      assert.equal(await d.getByRole("button", { name: "Deliver report" }).isEnabled(), true)
      await d.getByRole("button", { name: "Deliver report" }).click()
      await d.waitFor({ state: "hidden", timeout: 240_000 })
    }
    assert.equal(await orderStatus(rao.id), "delivered")
    const raoRep = (await admin.from("reports").select("pdf_path, page_count, directions_summary").eq("order_id", rao.id).single()).data
    const raoPdf = await pdfPages(raoRep.pdf_path)
    assert.equal(raoRep.directions_summary.floors, 2)
    assert.equal(raoPdf.pages, pdf1.pages * 2, "two floors -> two reports merged into one PDF")
    ok(`blocked while floor 2 was unfinished, then one merged ${raoPdf.pages}-page PDF (= 2 x ${pdf1.pages})`)

    log("Singh was claimed in the seed: another generator login cannot take it (DB-level)")
    {
      const other = createClient(API, LOCAL.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
      const { data: u } = await admin.auth.admin.createUser({ email: `e2e-other-${Date.now()}@test.local`, password: "Test-pass-12345!", email_confirm: true })
      await admin.from("user_roles").insert({ user_id: u.user.id, role: "report_generator" })
      await other.auth.signInWithPassword({ email: u.user.email, password: "Test-pass-12345!" })
      assert.ok((await other.rpc("claim_order", { p_order: singh.id })).error)
      assert.equal((await other.rpc("generator_tasks")).data.find((t) => t.order_id === singh.id), undefined)
      await admin.auth.admin.deleteUser(u.user.id)
      ok("claim refused, and the order is not in the second generator's queue")
    }

    log("a new customer places an order through the customer app: details, floor plan + 3 compass photos, review, pay")
    let placed
    {
      const cu = await newSession(browser, "new-customer")
      const c = cu.page
      await signIn(c, URLS.customer, "9100000050")
      await c.goto(`${URLS.customer}/order/property-type`)
      await c.getByRole("link", { name: /Residential/ }).first().click()
      await c.waitForURL(/property-details/)
      await c.locator("#customer-name").fill("Anil Gupta")
      await c.locator("#property-name").fill("Gupta Bungalow")
      await c.locator("#city").selectOption({ index: 1 })
      await c.getByRole("button", { name: "Continue" }).click()
      await c.waitForURL(/floor-plan/)
      const upload = async (button, file) => {
        const [chooser] = await Promise.all([c.waitForEvent("filechooser"), button.click()])
        await chooser.setFiles(file)
      }
      await upload(c.getByRole("button", { name: /Upload Floor Plan/ }), path.join(root, "scripts/fixtures/house-plan.pdf"))
      await c.getByText("Upload Successful").waitFor()
      const tiny = { name: "compass.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") }
      for (const slot of ["Entrance", "Center", "Last Wall"]) await upload(c.getByRole("button", { name: `Upload ${slot} compass direction` }), tiny)
      await shot(c, "14-customer-uploads")
      await c.getByRole("button", { name: "Continue to Review & Payment" }).click()
      await c.waitForURL(/review/)
      await c.getByRole("button", { name: /^Pay/ }).click()
      await c.waitForURL(/submitted/)
      await shot(c, "15-customer-submitted")
      await cu.ctx.close()

      const owner = (await admin.from("profiles").select("id").eq("phone", "919100000050").single()).data
      placed = (await admin.from("orders").select("id, order_number, status").eq("user_id", owner.id).single()).data
      assert.equal(placed.status, "paid")
      const kinds = (await admin.from("order_files").select("kind").eq("order_id", placed.id)).data.map((f) => f.kind).sort()
      assert.deepEqual(kinds, ["compass_center", "compass_entrance", "compass_last_wall", "floor_plan"])
      ok(`${placed.order_number} is paid with a floor plan and all 3 compass photos (uploaded through the UI, private bucket)`)
    }

    log("admin app: a non-admin is refused; the admin grants a role in Staff and assigns a generator")
    {
      const nope = await newSession(browser, "admin-denied")
      await signInRefused(nope.page, URLS.admin, "9100000001")
      ok("a customer number gets no code in the admin app")
      await nope.ctx.close()

      const adm = await newSession(browser, "admin")
      const p = adm.page
      await signIn(p, URLS.admin, "9000000001")
      await p.getByRole("heading", { name: "Orders" }).waitFor()
      await p.getByRole("link", { name: placed.order_number }).waitFor()
      await shot(p, "11-admin-orders")
      ok("the new order shows up in the admin Orders list")

      // Staff: grant the generator role to a brand-new login, then revoke it again
      const newbie = (await admin.auth.admin.createUser({ phone: "919000000009", phone_confirm: true })).data.user
      await p.goto(`${URLS.admin}/staff`)
      await p.getByPlaceholder("Mobile number").fill("9000000009")
      await p.getByRole("button", { name: "Grant role" }).click()
      await p.getByText("Role granted.").waitFor()
      assert.equal((await admin.from("user_roles").select("role").eq("user_id", newbie.id).eq("role", "report_generator")).data.length, 1)
      await shot(p, "12-admin-staff")
      await p.locator("li", { hasText: "9000000009" }).getByRole("button", { name: "Revoke" }).click()
      await p.locator("li", { hasText: "9000000009" }).waitFor({ state: "detached" })
      assert.equal((await admin.from("user_roles").select("role").eq("user_id", newbie.id).eq("role", "report_generator")).data.length, 0)
      await admin.auth.admin.deleteUser(newbie.id)
      ok("granted and revoked the report_generator role through the Staff page")

      // Orders: assign the generator to the new order. There is no consultant assignment any more.
      await p.goto(`${URLS.admin}/orders/${placed.id}`)
      await p.getByRole("heading", { name: placed.order_number }).waitFor()
      assert.equal(await p.locator("#u-consultant").count(), 0)
      await p.locator("#u-generator").selectOption({ label: "Test Generator" })
      await p.getByRole("button", { name: "Assign", exact: true }).click()
      await p.getByText("Assigned.").waitFor()
      const asg = await admin.from("order_assignments").select("user_id, role").eq("order_id", placed.id)
      assert.deepEqual(asg.data.map((x) => x.role), ["report_generator"])
      await shot(p, "13-admin-order")
      await p.goto(`${URLS.admin}/orders/${verma.id}`)
      await p.getByText("None booked.").waitFor()
      ok("generator assigned from the admin app; no consultant control; Verma has no consultation yet")
      await adm.ctx.close()
    }

    log("the customer downloads the report the moment it is delivered: no consultant is involved")
    const cust = await newSession(browser, "customer")
    const u = cust.page
    await signIn(u, URLS.customer, "9100000006")
    await u.goto(`${URLS.customer}/reports`)
    await u.getByText("Verma Residence").waitFor()
    assert.match(await body(u), /Completed/)
    await shot(u, "09-customer-reports")
    await u.goto(`${URLS.customer}/reports/${verma.id}`)
    await u.getByText("Your Vastu Report").waitFor()
    const dl = await u.request.get(`${URLS.customer}/reports/${verma.id}/download?dl=1`)
    assert.equal(dl.status(), 200)
    const dlBytes = await dl.body()
    assert.equal(dlBytes.subarray(0, 5).toString(), "%PDF-")
    assert.equal((await PDFDocument.load(dlBytes)).getPageCount(), pdf1.pages)
    assert.equal((await admin.from("notifications").select("id").eq("user_id", verma.userId).eq("kind", "order_delivered").gte("created_at", startedAt)).data.length, 1)
    ok(`customer notified and downloaded the ${pdf1.pages}-page report`)
    const raoCust = await newSession(browser, "customer-rao")
    await signIn(raoCust.page, URLS.customer, "9100000007")
    const raoDl = await raoCust.page.request.get(`${URLS.customer}/reports/${rao.id}/download?dl=1`)
    assert.equal(raoDl.status(), 200)
    assert.equal((await PDFDocument.load(await raoDl.body())).getPageCount(), raoPdf.pages)
    ok("the two-floor customer got the merged report too")
    {
      const fresh = await newSession(browser, "customer-new")
      await signIn(fresh.page, URLS.customer, "9100000050")
      assert.notEqual((await fresh.page.request.get(`${URLS.customer}/reports/${placed.id}/download?dl=1`)).status(), 200)
      ok("a paid order that has no delivered report has nothing to download")
      await fresh.ctx.close()
    }

    log("a consultant sees NEITHER report before any booking")
    const con = await newSession(browser, "consultant")
    const c = con.page
    await signIn(c, URLS.consultant, "9000000002")
    await c.goto(`${URLS.consultant}/reports`)
    await c.getByRole("heading", { name: "Reports" }).waitFor()
    assert.doesNotMatch(await body(c), /Anil Verma|Sunita Rao/)
    for (const o of [verma, rao]) assert.equal((await c.goto(`${URLS.consultant}/reports/${o.id}`)).status(), 404)
    ok("not listed, and the report URLs 404")

    log("Verma books Dr. Meera Sharma through the customer app and pays")
    const meeraC = (await admin.from("consultants").select("id").eq("slug", "meera-sharma").single()).data
    let when
    for (let d = 2; d < 14 && !when; d++) {
      const day = new Date(Date.now() + d * 86_400_000)
      const iso = day.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
      const slots = (await admin.rpc("available_slots", { p_consultant: meeraC.id, p_date: iso })).data
      if (slots?.length) when = { iso, day: Number(iso.slice(8)), month: Number(iso.slice(5, 7)) }
    }
    assert.ok(when, "the seeded consultant has an open day")
    await u.goto(`${URLS.customer}/consultants/meera-sharma/schedule`)
    if (when.month !== new Date().getMonth() + 1) await u.getByRole("button", { name: "Next month" }).click()
    await u.getByRole("button", { name: String(when.day), exact: true }).click()
    await u.getByRole("button", { name: /^\d\d:\d\d [AP]M$/ }).first().click()
    await u.getByRole("button", { name: "Continue" }).click()
    await u.waitForURL(/\/review/)
    await u.getByRole("button", { name: /^Pay/ }).click()
    await u.waitForURL(/confirmed/)
    await shot(u, "16-customer-booked")
    const booking = (await admin.from("bookings").select("id, status, order_id").eq("user_id", verma.userId).eq("consultant_id", meeraC.id).single()).data
    assert.equal(booking.status, "confirmed")
    assert.equal(booking.order_id, verma.id, "the booking carries Verma's delivered report")
    ok("booking confirmed and attached to Verma's report")

    log("with the paid booking in place the consultant sees Verma's report and PDF, and still not Rao's")
    await c.goto(`${URLS.consultant}/reports`)
    await c.locator("li", { hasText: "Anil Verma" }).waitFor()
    assert.doesNotMatch(await body(c), /Sunita Rao/)
    await shot(c, "06-consultant-queue")
    await c.locator("li", { hasText: "Anil Verma" }).getByRole("link", { name: "View report" }).click()
    await c.getByRole("heading", { name: "Vastu Report" }).waitFor()
    {
      const t = await body(c)
      assert.match(t, /Version 1/)
      assert.match(t, new RegExp(`${pdf1.pages} pages`))
      const href = await c.getByRole("link", { name: "Open report" }).getAttribute("href")
      const res = await fetch(href)
      assert.equal(res.status, 200)
      const bytes = Buffer.from(await res.arrayBuffer())
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-")
      assert.equal((await PDFDocument.load(bytes)).getPageCount(), pdf1.pages)
      ok("read-only report page with a working signed link to the same PDF the customer has")
    }
    await shot(c, "07-consultant-review")
    assert.equal((await c.goto(`${URLS.consultant}/reports/${rao.id}`)).status(), 404)
    await c.goto(`${URLS.consultant}/consultations/${booking.id}`)
    await c.getByRole("link", { name: "Open Vastu Report" }).waitFor()
    ok("Rao (no booking) stays hidden; the consultation page links to the report")

    log("generator's view of the delivered order is read-only")
    await g.goto(`${URLS.generator}/tasks/${verma.id}`)
    await planReady(g)
    await g.getByText("This report has been delivered to the customer.").first().waitFor()
    assert.equal(await g.getByRole("button", { name: "Deliver report" }).count(), 0)
    await shot(g, "10-delivered")
    ok("delivered banner, no workflow button")

    console.log("\nALL E2E CHECKS PASSED")
  } catch (e) {
    await dumpSessions()
    throw e
  } finally {
    await browser.close()
  }
}

let code = 0
try {
  await main()
} catch (e) {
  code = 1
  console.error("\nE2E FAILED:", e?.stack ?? e)
} finally {
  if (!process.env.E2E_KEEP) {
    stopAll()
    // leave the local database as we found it: the DB integration tests assume no seeded consultant data
    purgeTestInvoices()
    spawnSync("node", ["scripts/dev-data.mjs", "down"], { cwd: root, env: { ...process.env, ...LOCAL }, encoding: "utf8" })
  }
}
process.exit(code)
