"use server"

import { revalidatePath } from "next/cache"
import { requireConsultant } from "../../../lib/auth/consultant"
import { log } from "../../../lib/logger"
import { createClient } from "../../../lib/supabase/server"

/** Mark everything unread as read. RLS limits the update to the caller's own rows. */
export async function markAllRead(): Promise<void> {
  const me = await requireConsultant("/notifications")
  const { error } = await (await createClient())
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", me.userId)
    .is("read_at", null)
  if (error) log.error("markAllRead", "update failed", { userId: me.userId }, error)
  revalidatePath("/", "layout")
}
