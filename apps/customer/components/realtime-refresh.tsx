"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "../lib/supabase/client"

export type Watch = { table: string; filter?: string; event?: "INSERT" | "UPDATE" | "DELETE" | "*" }

/**
 * Re-runs the server component tree whenever a watched table changes (Supabase Realtime,
 * RLS-filtered). Keeps server-rendered pages live without hand-rolling client state.
 * Renders nothing.
 */
export function RealtimeRefresh({ channel, watch }: { channel: string; watch: Watch[] }) {
  const router = useRouter()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const key = JSON.stringify(watch)

  useEffect(() => {
    const supabase = createClient()
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => router.refresh(), 250) // coalesce bursts
    }
    let ch = supabase.channel(channel)
    for (const w of JSON.parse(key) as Watch[]) {
      ch = ch.on("postgres_changes", { event: w.event ?? "*", schema: "public", table: w.table, filter: w.filter }, refresh)
    }
    ch.subscribe()
    return () => {
      if (timer.current) clearTimeout(timer.current)
      void supabase.removeChannel(ch)
    }
  }, [channel, key, router])

  return null
}
