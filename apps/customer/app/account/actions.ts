"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { friendlyError } from "../../lib/errors"
import { log, fail } from "../../lib/logger"
import { createAdminClient } from "../../lib/supabase/admin"
import { createClient } from "../../lib/supabase/server"

const input = z.object({ confirm: z.literal("DELETE") })

/**
 * Deletes the account by anonymising it (see supabase/migrations/*_account_deletion.sql): personal
 * data and uploaded files go, financial records stay. Refused while an order or session is in flight.
 */
export async function deleteAccount(_prev: { error?: string } | undefined, formData: FormData): Promise<{ error?: string }> {
  if (!input.safeParse({ confirm: formData.get("confirm") }).success) return { error: 'Type DELETE to confirm.' }

  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims?.sub
  if (!userId) return { error: friendlyError("not_authenticated") }

  const admin = createAdminClient()
  const { data: paths, error } = await admin.rpc("anonymise_user", { p_user: userId })
  if (error) return { error: fail("deleteAccount", error) }

  if (paths?.length) {
    const { error: rmError } = await admin.storage.from("order-files").remove(paths)
    if (rmError) log.error("deleteAccount", "could not remove some files", { count: paths.length }, rmError)
  }

  await supabase.auth.signOut()
  redirect("/")
}
