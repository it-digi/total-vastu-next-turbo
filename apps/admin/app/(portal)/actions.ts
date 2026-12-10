"use server"

import { revalidatePath } from "next/cache"
import { requireAdmin } from "../../lib/auth/admin"
import { toE164 } from "../../lib/auth/phone"
import { log } from "../../lib/logger"
import { createAdminClient } from "../../lib/supabase/admin"
import { createClient } from "../../lib/supabase/server"
import type { Database } from "@repo/db/types"

type Status = Database["public"]["Enums"]["order_status"]
export type ActionResult = { ok: true; message: string } | { ok: false; error: string }

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v)
const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim()

/** Assign (or reassign) the report generator of an order. The RPC re-checks is_admin() and the role. (Consultants are never assigned: they see a report only through a booking.) */
export async function assignOrder(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const order = text(fd, "order")
  const user = text(fd, "user")
  const role = text(fd, "role")
  if (!isUuid(order) || !isUuid(user) || role !== "report_generator") return { ok: false, error: "Pick a person." }
  await requireAdmin(`/orders/${order}`)
  const supabase = await createClient()
  const { error } = await supabase.rpc("assign_order", { p_order: order, p_user: user, p_role: role })
  if (error) {
    log.error("assignOrder", "assign_order failed", { order, role }, error)
    return { ok: false, error: "Could not assign. Check the person still holds the role." }
  }
  revalidatePath(`/orders/${order}`)
  revalidatePath("/")
  return { ok: true, message: "Assigned." }
}

/** Cancel / refund / any other move the status machine allows an admin. The RPC enforces order_transitions. */
export async function setOrderStatus(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const order = text(fd, "order")
  const status = text(fd, "status") as Status
  if (!isUuid(order) || !status) return { ok: false, error: "Invalid request." }
  await requireAdmin(`/orders/${order}`)
  const supabase = await createClient()
  const { error } = await supabase.rpc("staff_set_order_status", { p_order: order, p_status: status, p_note: text(fd, "note") || undefined })
  if (error) {
    log.error("setOrderStatus", "staff_set_order_status failed", { order, status }, error)
    return { ok: false, error: "That status change is not allowed." }
  }
  revalidatePath(`/orders/${order}`)
  revalidatePath("/")
  return { ok: true, message: "Status updated." }
}

/**
 * Give a phone number the report-generator or consultant role. The person must have signed in to any Total Vastu app
 * once (that creates the profile). A consultant also needs a `consultants` row for the consultant app: created here
 * with the given name and fee (service role, after the admin check).
 */
export async function grantRole(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireAdmin("/staff")
  const e164 = toE164(text(fd, "phone"))
  const role = text(fd, "role")
  if (!e164) return { ok: false, error: "Enter a valid 10-digit mobile number." }
  if (role !== "report_generator" && role !== "consultant") return { ok: false, error: "Pick a role." }

  const db = createAdminClient()
  const { data: profile } = await db.from("profiles").select("id").eq("phone", e164.slice(1)).maybeSingle()
  if (!profile) return { ok: false, error: "No account for that number yet. Ask them to sign in once to the customer app, then try again." }

  if (role === "consultant") {
    const name = text(fd, "name")
    const fee = Math.round(Number(text(fd, "fee")) * 100)
    const { data: existing } = await db.from("consultants").select("id").eq("profile_id", profile.id).maybeSingle()
    if (!existing) {
      if (!name || !Number.isFinite(fee) || fee < 0) return { ok: false, error: "A new consultant needs a name and a fee (₹)." }
      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "consultant"}-${profile.id.slice(0, 6)}`
      const { error } = await db.from("consultants").insert({ profile_id: profile.id, name, slug, fee_paise: fee })
      if (error) {
        log.error("grantRole", "consultant insert failed", undefined, error)
        return { ok: false, error: "Could not create the consultant profile." }
      }
    } else {
      await db.from("consultants").update({ is_active: true }).eq("id", existing.id)
    }
  }

  const { error } = await db.from("user_roles").upsert({ user_id: profile.id, role, granted_by: me.id })
  if (error) {
    log.error("grantRole", "user_roles upsert failed", undefined, error)
    return { ok: false, error: "Could not grant the role." }
  }
  revalidatePath("/staff")
  return { ok: true, message: "Role granted." }
}

export async function revokeRole(fd: FormData) {
  const user = text(fd, "user")
  const role = text(fd, "role")
  if (!isUuid(user) || (role !== "report_generator" && role !== "consultant")) return
  await requireAdmin("/staff")
  const supabase = await createClient() // RLS: only admins may delete user_roles
  const { error } = await supabase.from("user_roles").delete().eq("user_id", user).eq("role", role)
  if (error) log.error("revokeRole", "delete failed", { role }, error)
  revalidatePath("/staff")
}
