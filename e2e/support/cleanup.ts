import { spawnSync } from "node:child_process"
import { DB_PHONE_PREFIX } from "./factories"
import { admin, stack } from "./supabase"

/**
 * Remove everything the suite created (all phones start with 91999) and unlink the test consultant.
 * Invoices are immutable (trigger), so a customer who paid through the UI is cleaned up through psql, local DB only.
 */
export async function purgeTestData() {
  spawnSync("psql", [stack.dbUrl, "-q", "-c",
    "begin; alter table public.invoices disable trigger invoices_no_change; " +
    `delete from public.invoices where payment_id in (select id from public.payments where user_id in (select id from public.profiles where phone like '${DB_PHONE_PREFIX}%')); ` +
    "alter table public.invoices enable trigger invoices_no_change; commit;"], { encoding: "utf8" })

  const { data: profiles } = await admin.from("profiles").select("id").like("phone", `${DB_PHONE_PREFIX}%`)
  const ids = (profiles ?? []).map((p) => p.id as string)
  if (!ids.length) return

  await admin.from("consultants").update({ profile_id: null }).in("profile_id", ids)
  const { data: orders } = await admin.from("orders").select("id").in("user_id", ids)
  const orderIds = (orders ?? []).map((o) => o.id as string)
  if (orderIds.length) {
    const { data: reports } = await admin.from("reports").select("id").in("order_id", orderIds)
    const reportIds = (reports ?? []).map((r) => r.id as string)
    if (reportIds.length) {
      const { data: qs } = await admin.from("questions").select("id").in("report_id", reportIds)
      const qIds = (qs ?? []).map((q) => q.id as string)
      if (qIds.length) await admin.from("question_replies").delete().in("question_id", qIds)
      await admin.from("questions").delete().in("report_id", reportIds)
      await admin.from("reports").delete().in("id", reportIds)
    }
    for (const o of orderIds) {
      const { data: objs } = await admin.storage.from("reports").list(o)
      if (objs?.length) await admin.storage.from("reports").remove(objs.map((f) => `${o}/${f.name}`))
    }
    const { data: files } = await admin.from("order_files").select("storage_path").in("order_id", orderIds)
    if (files?.length) await admin.storage.from("order-files").remove(files.map((f) => f.storage_path as string))
    await admin.from("order_assignments").delete().in("order_id", orderIds)
  }
  await admin.from("order_assignments").delete().in("assigned_by", ids)
  await admin.from("notifications").delete().in("user_id", ids)
  const { data: pays } = await admin.from("payments").select("id").in("user_id", ids)
  const payIds = (pays ?? []).map((x) => x.id as string)
  if (payIds.length) {
    await admin.from("refunds").delete().in("payment_id", payIds)
    await admin.from("payments").delete().in("id", payIds)
  }
  await admin.from("bookings").delete().in("user_id", ids)
  if (orderIds.length) await admin.from("orders").delete().in("id", orderIds)
  await admin.from("properties").delete().in("user_id", ids)
  for (const id of ids) await admin.auth.admin.deleteUser(id)
}
