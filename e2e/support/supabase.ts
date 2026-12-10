import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { readStack } from "./env"

const stack = readStack()

/** Service-role client for arranging and verifying data. Tests act through the UI; they check the outcome here. */
export const admin: SupabaseClient = createClient(stack.apiUrl, stack.secretKey, { auth: { persistSession: false } })

/** A client signed in as nobody in particular: used to prove what a given session may or may not do. */
export const anonClient = (): SupabaseClient => createClient(stack.apiUrl, stack.publishableKey, { auth: { persistSession: false } })

export { stack }
