"use server"

import { revalidatePath } from "next/cache"
import { requireConsultant } from "../../../lib/auth/consultant"
import { log } from "../../../lib/logger"
import { createClient } from "../../../lib/supabase/server"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Close a started session as completed or no-show. `finish_booking` re-checks ownership and timing in SQL. */
export async function finishConsultation(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "")
  const status = formData.get("status")
  if (!UUID.test(id) || (status !== "completed" && status !== "no_show")) return
  await requireConsultant(`/consultations/${id}`)

  const { error } = await (await createClient()).rpc("finish_booking", { p_booking: id, p_status: status })
  if (error) log.warn("finishConsultation", "finish_booking rejected", { bookingId: id, status }, error)
  revalidatePath("/", "layout")
}
