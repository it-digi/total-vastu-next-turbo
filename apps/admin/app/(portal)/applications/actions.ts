"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { APPLICATION_STATUSES as STATUSES } from "../../../components/portal/application-status"
import { requireAdmin } from "../../../lib/auth/admin"
import { log } from "../../../lib/logger"
import { createClient } from "../../../lib/supabase/server"
import type { ActionResult } from "../actions"

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v)
const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim()

/** Mark a consultant application approved / rejected / new. RLS allows admins to change the status column only. */
export async function setApplicationStatus(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = text(fd, "id")
  const status = text(fd, "status") as (typeof STATUSES)[number]
  if (!isUuid(id) || !STATUSES.includes(status)) return { ok: false, error: "Invalid request." }
  await requireAdmin(`/applications/${id}`)
  const supabase = await createClient()
  const { error, count } = await supabase.from("consultant_applications").update({ status }, { count: "exact" }).eq("id", id)
  if (error || count === 0) {
    log.error("setApplicationStatus", "update failed", { id, status }, error)
    return { ok: false, error: "Could not update the status." }
  }
  revalidatePath(`/applications/${id}`)
  revalidatePath("/applications")
  return { ok: true, message: "Status updated." }
}

/** Delete an application for good (spam, test rows, or on the applicant's request). */
export async function deleteApplication(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = text(fd, "id")
  if (!isUuid(id)) return { ok: false, error: "Invalid request." }
  if (text(fd, "confirm") !== "DELETE") return { ok: false, error: "Type DELETE to confirm." }
  await requireAdmin(`/applications/${id}`)
  const supabase = await createClient()
  const { error, count } = await supabase.from("consultant_applications").delete({ count: "exact" }).eq("id", id)
  if (error || count === 0) {
    log.error("deleteApplication", "delete failed", { id }, error)
    return { ok: false, error: "Could not delete the application." }
  }
  log.info("deleteApplication", "consultant application deleted", { id })
  revalidatePath("/applications")
  redirect("/applications")
}
