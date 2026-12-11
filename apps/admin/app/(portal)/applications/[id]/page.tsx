import Link from "next/link"
import { notFound } from "next/navigation"
import type { ReactNode } from "react"
import { unseal } from "@repo/db/sealed"
import { ActionForm } from "../../../../components/portal/action-form"
import { APPLICATION_STATUSES, ApplicationStatus, applicationStatusLabel } from "../../../../components/portal/application-status"
import { BTN, FIELD } from "../../../../components/portal/styles"
import { fmtDateTime } from "../../../../lib/format"
import { log } from "../../../../lib/logger"
import { createAdminClient } from "../../../../lib/supabase/admin"
import { createClient } from "../../../../lib/supabase/server"
import { deleteApplication, setApplicationStatus } from "../actions"

export const metadata = { referrer: "no-referrer" }

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  // RLS returns the row to admins only; the portal layout has already checked the admin role.
  const { data: a, error } = await supabase.from("consultant_applications").select("*").eq("id", id).maybeSingle()
  if (error) throw error
  if (!a) notFound()

  /** Decrypts one stored number. A failure (key missing or changed) is shown in place, never as a crash. */
  const open = (sealed: string, last4: string, what: string) => {
    try {
      return unseal(sealed)
    } catch (err) {
      log.error("applicationPage", "could not decrypt a stored number", { id, what }, err)
      return `•••• ${last4} (cannot decrypt: check CONSULTANT_DATA_KEY)`
    }
  }

  const row = (label: string, value: ReactNode, mono = false) => (
    <div className="grid grid-cols-[180px_1fr] gap-3 border-b border-[#f1f1f3] py-2.5 last:border-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`break-words ${mono ? "font-mono tracking-wide" : ""}`}>{value}</dd>
    </div>
  )
  const card = (title: string, children: ReactNode) => (
    <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
      <h2 className="text-lg font-medium">{title}</h2>
      <dl className="mt-3 text-sm">{children}</dl>
    </section>
  )

  const aadhaar = open(a.aadhaar_sealed, a.aadhaar_last4, "aadhaar")

  // The photo and resume sit in the private order-files bucket, outside any order, so staff policies do not cover them:
  // sign short-lived links with the service role (this page is admin-only, checked by the portal layout and RLS above).
  const sign = async (path: string | null, what: string) => {
    if (!path) return null
    const { data: signed, error: signError } = await createAdminClient().storage.from("order-files").createSignedUrl(path, 3600)
    if (signError) log.error("applicationPage", "could not sign a file link", { id, what }, signError)
    return signed?.signedUrl ?? null
  }
  const [photoUrl, resumeUrl, panCardUrl, aadhaarCardUrl] = await Promise.all([
    sign(a.photo_path, "photo"),
    sign(a.resume_path, "resume"),
    sign(a.pan_card_path, "panCard"),
    sign(a.aadhaar_card_path, "aadhaarCard"),
  ])
  const fileRow = (label: string, url: string | null, path: string | null) =>
    row(
      label,
      url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-orange-600 hover:underline">Open file</a>
      ) : path ? (
        "Uploaded, but the link could not be created. Try again later."
      ) : (
        "—"
      ),
    )

  return (
    <>
      <Link href="/applications" className="text-sm text-orange-600 hover:underline">← All applications</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {photoUrl ? (
          <a href={photoUrl} target="_blank" rel="noopener noreferrer" title="Open the full photo">
            <img src={photoUrl} alt={`Photo of ${a.full_name}`} className="h-16 w-16 rounded-full object-cover ring-1 ring-[#e2e2e4]" />
          </a>
        ) : null}
        <h1 className="text-2xl font-semibold">{a.full_name}</h1>
        <ApplicationStatus status={a.status} />
      </div>
      <p className="mt-1 text-sm text-slate-500">Submitted {fmtDateTime(a.created_at)}. Sensitive data: do not copy it outside the admin portal.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {card(
          "About",
          <>
            {row("Mobile", `+91 ${a.phone}`)}
            {row("Age", a.age)}
            {row("Qualification", a.qualification)}
            {row("Experience in Vastu", `${a.experience_years} ${a.experience_years === 1 ? "year" : "years"}`)}
            {row("Experience details", a.experience_details ? <span className="whitespace-pre-line">{a.experience_details}</span> : "—")}
            {fileRow("Photo", photoUrl, a.photo_path)}
            {fileRow("Profile / resume", resumeUrl, a.resume_path)}
          </>,
        )}
        <div className="flex flex-col gap-6">
          {card(
            "Identity (KYC)",
            <>
              {row("PAN", open(a.pan_sealed, a.pan_last4, "pan"), true)}
              {row("Aadhaar", /^\d{12}$/.test(aadhaar) ? aadhaar.replace(/(\d{4})(?=\d)/g, "$1 ") : aadhaar, true)}
              {fileRow("PAN card", panCardUrl, a.pan_card_path)}
              {fileRow("Aadhaar card", aadhaarCardUrl, a.aadhaar_card_path)}
            </>,
          )}
          {card(
            "Bank account",
            <>
              {row("Account holder", a.account_holder)}
              {row("Bank", a.bank_name)}
              {row("Account number", open(a.account_sealed, a.account_last4, "account"), true)}
              {row("IFSC", a.ifsc, true)}
            </>,
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5">
          <h2 className="text-lg font-medium">Status</h2>
          <ActionForm action={setApplicationStatus} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={a.id} />
            <select name="status" defaultValue={a.status} className={FIELD}>
              {APPLICATION_STATUSES.map((s) => (
                <option key={s} value={s}>{applicationStatusLabel(s)}</option>
              ))}
            </select>
            <button className={BTN}>Save</button>
          </ActionForm>
          <p className="mt-3 text-xs text-slate-500">Approving here only records the decision. To let them sign in to the consultant app, grant the Consultant role on the Staff page.</p>
        </section>
        <section className="rounded-[14px] border border-red-200 bg-white p-5">
          <h2 className="text-lg font-medium text-red-700">Delete application</h2>
          <p className="mt-1 text-sm text-slate-600">Removes these details for good. Use for spam, tests, or when the applicant asks.</p>
          <ActionForm action={deleteApplication} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={a.id} />
            <input name="confirm" placeholder="Type DELETE" autoComplete="off" className={FIELD} />
            <button className="h-10 rounded-[9px] bg-red-600 px-4 text-[13px] font-bold text-white hover:bg-red-600/90">Delete</button>
          </ActionForm>
        </section>
      </div>
    </>
  )
}
