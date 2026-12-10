import "server-only"
import { cache } from "react"
import type { Me } from "../auth/consultant"
import { createClient } from "../supabase/server"
import { openQuestionCount } from "./messages"

/** Sidebar counters: unread notifications and client questions still waiting for an answer. */
export const getBadges = cache(async (me: Me) => {
  const { count } = await (await createClient())
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", me.userId)
    .is("read_at", null)
  return { messages: await openQuestionCount(me), notifications: count ?? 0 }
})
