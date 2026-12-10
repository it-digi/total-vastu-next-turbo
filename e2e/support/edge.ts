import { randomUUID } from "node:crypto"
import type { Page } from "@playwright/test"
import { admin } from "./supabase"

export type CouponSpec = {
  kind?: "percent" | "flat"
  value?: number
  maxDiscountPaise?: number | null
  minAmountPaise?: number
  appliesTo?: ("report_order" | "consultation")[]
  maxUses?: number | null
  usedCount?: number
  perUserLimit?: number
  startsInMs?: number | null
  expiresInMs?: number | null
  active?: boolean
}

/** Coupon codes are upper case, 3-32 characters; every test gets its own. */
export const uniqueCouponCode = (label = "E2E") => `${label}${randomUUID().replace(/-/g, "").slice(0, 8)}`.toUpperCase()

/** A coupon owned by one test. Remove it with `removeCoupon` (payments keep their row: `coupon_id` is set null). */
export async function createCoupon(spec: CouponSpec = {}): Promise<string> {
  const code = uniqueCouponCode()
  const at = (ms: number | null | undefined) => (ms == null ? null : new Date(Date.now() + ms).toISOString())
  const { error } = await admin.from("coupons").insert({
    code,
    kind: spec.kind ?? "percent",
    value: spec.value ?? 10,
    max_discount_paise: spec.maxDiscountPaise ?? null,
    min_amount_paise: spec.minAmountPaise ?? 0,
    applies_to: spec.appliesTo ?? ["report_order", "consultation"],
    max_uses: spec.maxUses ?? null,
    used_count: spec.usedCount ?? 0,
    per_user_limit: spec.perUserLimit ?? 1,
    starts_at: at(spec.startsInMs),
    expires_at: at(spec.expiresInMs),
    is_active: spec.active ?? true,
  })
  if (error) throw new Error(`createCoupon: ${error.message}`)
  return code
}

export async function removeCoupon(code: string) {
  await admin.from("coupons").delete().eq("code", code)
}

const CHAIN = ["draft", "awaiting_payment", "paid", "data_verification", "report_preparation", "in_review", "delivered"]

/**
 * Move an order to another status behind the app's back (service role), e.g. to pay or cancel it while the customer has the
 * page open. The status machine only allows single steps, so a move forward walks through every step in between.
 */
export async function setOrderStatus(orderId: string, status: string) {
  const { data, error: readError } = await admin.from("orders").select("status").eq("id", orderId).single()
  if (readError) throw new Error(`setOrderStatus: ${readError.message}`)
  const from = CHAIN.indexOf(data.status as string)
  const to = CHAIN.indexOf(status)
  const steps = from >= 0 && to > from ? CHAIN.slice(from + 1, to + 1) : [status]
  for (const step of steps) {
    const { error } = await admin.from("orders").update({ status: step }).eq("id", orderId)
    if (error) throw new Error(`setOrderStatus: ${error.message}`)
  }
}

/** How many pixels wider than the window the page is (0 = no sideways scrolling). */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth))
}

/** A page where `/sign-in?next=<path>` is expected after the session is gone. */
export const signInFor = (path: string) => new RegExp(`/sign-in\\?next=${encodeURIComponent(path).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)

/** Seconds in a day etc. for test data that has to be in the past or future. */
export const MINUTE = 60_000
export const DAY = 86_400_000

export const pngFile = (name: string, size?: number) => ({ name, mimeType: "image/png", buffer: Buffer.alloc(size ?? 100, 1) })

/** The first day within two weeks on which `consultantId` has open slots, as the calendar shows it. */
export async function firstOpenDay(consultantId: string): Promise<{ iso: string; date: number; month: number; slots: string[] }> {
  for (let d = 2; d < 14; d++) {
    const iso = new Date(Date.now() + d * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    const { data } = await admin.rpc("available_slots", { p_consultant: consultantId, p_date: iso })
    if (data?.length) return { iso, date: Number(iso.slice(8)), month: Number(iso.slice(5, 7)), slots: (data as { slot_start: string }[]).map((r) => r.slot_start) }
  }
  throw new Error("the consultant has no open day in the next two weeks")
}

/** Two different listed consultants (the migration seeds several). */
export async function twoConsultants() {
  const { data } = await admin.from("consultants").select("id, slug, name").eq("is_active", true).order("slug").limit(2)
  if (!data || data.length < 2) throw new Error("need two listed consultants")
  return data as { id: string; slug: string; name: string }[]
}

/** `factory.createBooking` picks a random slot far in the future; on the rare clash with another booking, pick another. */
export async function createBookingSafely(opts: Parameters<typeof import("./factories").createBooking>[0]) {
  const { createBooking } = await import("./factories")
  for (let attempt = 1; ; attempt++) {
    try {
      return await createBooking(opts)
    } catch (e) {
      if (attempt >= 6 || !/busy_slots_no_overlap/.test(String(e))) throw e
    }
  }
}
