import { randomInt, randomUUID } from "node:crypto"
import { housePlanPdf, planPng, TINY_PNG } from "./files"
import { admin, anonClient, stack } from "./supabase"

/** Every phone the suite creates starts with this (+91 in the database), so cleanup can find them all. */
export const PHONE_PREFIX = "999"
export const DB_PHONE_PREFIX = `91${PHONE_PREFIX}`

export type Role = "admin" | "consultant" | "report_generator"
export type TestUser = { id: string; phone: string; email: string; password: string; name: string }

export const uniquePhone = () => `${PHONE_PREFIX}${String(randomInt(0, 10_000_000)).padStart(7, "0")}`
export const unique = (label: string) => `${label} ${randomUUID().slice(0, 6)}`

function must<T>(label: string, r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(`${label}: ${r.error.message}`)
  return r.data as NonNullable<T> // `.single()` queries error when empty; writes without `.select()` return null
}

export async function createUser(opts: { name?: string; roles?: Role[] } = {}): Promise<TestUser> {
  const phone = uniquePhone()
  const user = { phone, email: `${phone}@e2e.test`, password: `Pw-${randomUUID()}`, name: opts.name ?? unique("Customer") }
  const { data, error } = await admin.auth.admin.createUser({ phone: `91${phone}`, phone_confirm: true, email: user.email, email_confirm: true, password: user.password })
  if (error || !data.user) throw new Error(`createUser: ${error?.message}`)
  must("profile name", await admin.from("profiles").update({ full_name: user.name }).eq("id", data.user.id))
  for (const role of opts.roles ?? []) must("role", await admin.from("user_roles").insert({ user_id: data.user.id, role }))
  return { id: data.user.id, ...user }
}
export const createGenerator = (name = unique("Generator")) => createUser({ name, roles: ["report_generator"] })
export const createAdmin = (name = unique("Admin")) => createUser({ name, roles: ["admin"] })

/** A consultant login linked to a listed consultant profile (the seeded "meera-sharma"). Unlinked again by cleanup. */
export async function createConsultant(slug = "meera-sharma") {
  const user = await createUser({ name: "Dr. E2E", roles: ["consultant"] })
  const c = must("consultant", await admin.from("consultants").update({ profile_id: user.id }).eq("slug", slug).select("id, slug").single())
  return { ...user, consultantId: c.id as string, slug: c.slug as string }
}

type Slot = "entrance" | "center" | "last_wall"
export type OrderSpec = {
  customer?: TestUser
  propertyName?: string
  /** [latitude, longitude] of the property; they cannot be changed once the order is submitted */
  location?: [number, number]
  propertyType?: "residential" | "industrial"
  /** one floor-plan file per entry */
  plans?: ("pdf" | "png")[]
  /** AI-read compass headings stored on the order: [degrees, cardinal] */
  compass?: Partial<Record<Slot, [number, string]>>
  /** old orders: compass photos in storage instead of readings */
  legacyPhotos?: boolean
  /** "draft": the customer is still filling it in; "paid" waits in the queue; "data_verification" is already claimed by `generator` */
  status?: "draft" | "paid" | "data_verification"
  generator?: TestUser
}

export type TestOrder = { id: string; orderNumber: string; propertyName: string; customer: TestUser; floorIds: string[]; planPaths: string[] }

/** An order (paid by default) with real files in private storage, as the customer app would have produced it. */
export async function createOrder(spec: OrderSpec = {}): Promise<TestOrder> {
  const customer = spec.customer ?? (await createUser())
  const propertyName = spec.propertyName ?? unique("Villa")
  const type = spec.propertyType ?? "residential"
  const { data: products } = await admin.from("products").select("id, property_type").eq("kind", "report")
  const productId = (products?.find((p) => p.property_type === type) ?? products?.[0])?.id

  const prop = must("property", await admin.from("properties").insert({ user_id: customer.id, property_type: type, name: propertyName, city: "Jaipur", state: "Rajasthan", address_line: "Malviya Nagar", latitude: spec.location?.[0], longitude: spec.location?.[1] }).select("id").single())
  const order = must("order", await admin.from("orders").insert({ user_id: customer.id, product_id: productId, property_id: prop.id }).select("id, order_number").single())
  if (spec.status !== "draft") for (const status of ["awaiting_payment", "paid"]) must(`order ${status}`, await admin.from("orders").update({ status }).eq("id", order.id))

  const files: { kind: string; name: string; mime: string; body: Buffer }[] = (spec.plans ?? ["pdf"]).map((k, i) => ({
    kind: "floor_plan", name: `floor-${i + 1}.${k}`, mime: k === "pdf" ? "application/pdf" : "image/png", body: k === "pdf" ? housePlanPdf() : planPng(900, 640),
  }))
  if (spec.legacyPhotos) for (const s of ["entrance", "center", "last_wall"]) files.push({ kind: `compass_${s}`, name: `${s}.png`, mime: "image/png", body: planPng(400, 300) })

  const floorIds: string[] = []
  const planPaths: string[] = []
  for (const f of files) {
    const path = `${customer.id}/${order.id}/${f.kind}-${f.name}`
    must("upload", { data: true, error: (await admin.storage.from("order-files").upload(path, f.body, { contentType: f.mime, upsert: true })).error })
    const row = must("order file", await admin.from("order_files").insert({ order_id: order.id, user_id: customer.id, kind: f.kind, storage_path: path, file_name: f.name, mime_type: f.mime, size_bytes: f.body.length }).select("id").single())
    if (f.kind === "floor_plan") { floorIds.push(row.id); planPaths.push(path) }
  }

  if (spec.compass) {
    const cols = Object.fromEntries(Object.entries(spec.compass).flatMap(([slot, [deg, card]]) => [[`compass_${slot}_deg`, deg], [`compass_${slot}_cardinal`, card]]))
    must("compass", await admin.from("orders").update(cols).eq("id", order.id))
  }
  if (spec.status === "data_verification") {
    if (!spec.generator) throw new Error("status data_verification needs a generator")
    must("assign", await admin.from("order_assignments").insert({ order_id: order.id, user_id: spec.generator.id, role: "report_generator" }))
    must("verification", await admin.from("orders").update({ status: "data_verification" }).eq("id", order.id))
  }
  return { id: order.id, orderNumber: order.order_number, propertyName, customer, floorIds, planPaths }
}

/** Generator finished: a report with one PDF version, order delivered (what `deliver_generated_report` leaves behind). */
export async function deliverReport(order: TestOrder, generator: TestUser) {
  must("assign", await admin.from("order_assignments").insert({ order_id: order.id, user_id: generator.id, role: "report_generator" }))
  const path = `${order.id}/seed.pdf`
  must("pdf", { data: true, error: (await admin.storage.from("reports").upload(path, housePlanPdf(), { contentType: "application/pdf", upsert: true })).error })
  const report = must("report", await admin.from("reports").insert({ order_id: order.id, user_id: order.customer.id, title: order.propertyName }).select("id").single())
  must("version", await admin.from("report_versions").insert({ report_id: report.id, version: 1, pdf_path: path, pdf_size_bytes: housePlanPdf().length, page_count: 1 }))
  for (const status of ["data_verification", "report_preparation", "delivered"]) must(`order ${status}`, await admin.from("orders").update({ status }).eq("id", order.id))
}

/** A listed consultant (the migration seeds a few). */
export async function anyConsultant() {
  const { data } = await admin.from("consultants").select("id, slug, name").eq("is_active", true).order("slug").limit(1).single()
  return data as { id: string; slug: string; name: string }
}

/** A consultation booking row as the booking function would leave it. */
export async function createBooking(opts: { customer: TestUser; consultantId: string; status?: "pending_payment" | "confirmed"; holdExpiresInMs?: number; startsInDays?: number }) {
  // far from every other test's slots: a consultant cannot be double booked
  const start = new Date(Date.now() + (opts.startsInDays ?? 30 + randomInt(0, 300)) * 86_400_000 + randomInt(0, 24) * 3_600_000)
  start.setUTCMinutes(0, 0, 0)
  const status = opts.status ?? "pending_payment"
  return must("booking", await admin.from("bookings").insert({
    user_id: opts.customer.id, consultant_id: opts.consultantId, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 45 * 60_000).toISOString(), status,
    fee_paise: 150000, ...(status === "pending_payment" ? { hold_expires_at: new Date(Date.now() + (opts.holdExpiresInMs ?? 600_000)).toISOString() } : { confirmed_at: new Date().toISOString() }),
  }).select("id").single()) as { id: string }
}

export async function createNotification(user: TestUser, over: { title?: string; body?: string; link?: string } = {}) {
  return must("notification", await admin.from("notifications").insert({ user_id: user.id, kind: "system_update", title: over.title ?? "Report update", body: over.body ?? "Something changed", link: over.link ?? "/reports" }).select("id").single()) as { id: string }
}

/** Replace what is stored for a floor plan (to simulate a corrupt upload). */
export async function overwritePlan(order: TestOrder, index: number, body: Buffer, contentType: string) {
  const { error } = await admin.storage.from("order-files").upload(order.planPaths[index]!, body, { contentType, upsert: true })
  if (error) throw new Error(`overwritePlan: ${error.message}`)
}

const COOKIE_CHUNK = 3180 // @supabase/ssr splits a session cookie above this size into <name>.0, <name>.1, ...

/** The cookies Supabase SSR keeps the session in. Logging in by API keeps UI tests about the feature, not the login. */
export async function sessionCookies(user: TestUser): Promise<{ name: string; value: string; domain: string; path: string }[]> {
  const { data, error } = await anonClient().auth.signInWithPassword({ email: user.email, password: user.password })
  if (error || !data.session) throw new Error(`sign-in: ${error?.message}`)
  const value = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url")
  const name = `sb-${new URL(stack.apiUrl).hostname.split(".")[0]}-auth-token`
  const chunks = value.length <= COOKIE_CHUNK ? [value] : value.match(new RegExp(`.{1,${COOKIE_CHUNK}}`, "g"))!
  // browsers share cookies across ports, so these open all four apps
  return chunks.map((v, i) => ({ name: chunks.length === 1 ? name : `${name}.${i}`, value: v, domain: "localhost", path: "/" }))
}
