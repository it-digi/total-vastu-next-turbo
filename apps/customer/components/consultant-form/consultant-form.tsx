"use client"

import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react"
import { submitApplication } from "../../app/consultant_form/actions"
import "../landing/icons/style.css" // the landing page's icon font, for the same send button
import { AttachmentField, type Upload } from "./attachment-field"
import { ATTACHMENT_INFO, ATTACHMENTS, CLEAN, FIELDS, LIMITS, RULES, type Attachment, type Field, type Values } from "./rules"
import { applicationWhatsAppUrl } from "./whatsapp"

const EMPTY = Object.fromEntries(FIELDS.map((k) => [k, ""])) as Values
const NO_FILES = Object.fromEntries(ATTACHMENTS.map((k) => [k, null])) as Record<Attachment, Upload | null>
const NO_NOTES = Object.fromEntries(ATTACHMENTS.map((k) => [k, ""])) as Record<Attachment, string>

/** Everything Send checks, in the order it appears on the page, so the first problem gets the focus. */
const PAGE_ORDER: (Field | Attachment)[] = [
  ...FIELDS.slice(0, FIELDS.indexOf("pan")),
  "photo",
  "resume",
  "pan",
  "aadhaar",
  "panCard",
  "aadhaarCard",
  ...FIELDS.slice(FIELDS.indexOf("aadhaar") + 1),
]

const INPUT =
  "h-11 w-full rounded-[10px] border border-[#e2e2e4] bg-white px-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/15 aria-[invalid=true]:border-orange-600"

export function ConsultantForm({ formKey }: { formKey: string }) {
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [sent, setSent] = useState(false)
  const [files, setFiles] = useState(NO_FILES)
  const [fileNotes, setFileNotes] = useState(NO_NOTES)
  const links = Object.fromEntries(ATTACHMENTS.map((k) => [k, files[k]?.url])) as Partial<Record<Attachment, string>>
  const successRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (sent) successRef.current?.focus()
  }, [sent])

  const check = (key: Field, next: Values) => setErrors((e) => ({ ...e, [key]: RULES[key](next[key], next) }))

  const update = (key: Field, raw: string) => {
    const value = CLEAN[key]?.(raw) ?? raw
    const next = { ...values, [key]: value }
    setValues(next)
    if (errors[key] || key === "consent") check(key, next)
    // A field that depends on this one is checked again once it has been checked before.
    if (key === "accountNumber" && errors.accountNumberConfirm !== undefined && next.accountNumberConfirm) check("accountNumberConfirm", next)
    if (key === "age" && errors.experienceYears !== undefined && next.experienceYears) check("experienceYears", next)
  }

  const input = (key: Field, extra: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      id={`cf-${key}`}
      name={key}
      value={values[key]}
      aria-invalid={errors[key] ? true : undefined}
      aria-describedby={`cf-${key}-err`}
      onChange={(e) => update(key, e.target.value)}
      onBlur={() => values[key].trim() && check(key, values)}
      className={INPUT}
      {...extra}
    />
  )

  const field = (key: Field, label: string, control: ReactNode, opts: { hint?: string; optional?: boolean; full?: boolean } = {}) => (
    <div className={opts.full ? "sm:col-span-2" : ""}>
      <label htmlFor={`cf-${key}`} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label} {opts.optional ? <span className="font-normal text-slate-500">(optional)</span> : <span className="text-orange-600" aria-hidden="true">*</span>}
      </label>
      {control}
      {opts.hint && !errors[key] ? <p className="mt-1 text-xs text-slate-500">{opts.hint}</p> : null}
      <p id={`cf-${key}-err`} role="alert" className="mt-1 text-xs font-medium text-orange-600 empty:hidden">
        {errors[key]}
      </p>
    </div>
  )

  const section = (title: string, note: string, children: ReactNode) => (
    <section className="rounded-[14px] border border-[#e2e2e4] bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{note}</p>
      <div className="mt-5 grid gap-x-4 gap-y-5 sm:grid-cols-2">{children}</div>
    </section>
  )

  const attachment = (kind: Attachment, label: string, hint: string) => (
    <AttachmentField
      kind={kind}
      required={ATTACHMENT_INFO[kind].required}
      label={label}
      hint={hint}
      formKey={formKey}
      upload={files[kind]}
      note={fileNotes[kind]}
      onChange={(u) => setFiles((f) => ({ ...f, [kind]: u }))}
      onClearNote={() => setFileNotes((n) => ({ ...n, [kind]: "" }))}
    />
  )

  /** Why a file stops Send, or "": required files must be there, and any chosen file must have finished uploading. */
  const fileProblem = (kind: Attachment) => {
    const f = files[kind]
    const { required, missing } = ATTACHMENT_INFO[kind]
    if (!f) return required ? missing : ""
    if (f.state === "uploading") return "Please wait for this file to finish uploading."
    if (f.state === "error") return required ? "This file was not uploaded. Please choose it again." : "Your file was not attached. Try again, or remove it."
    return ""
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const next = Object.fromEntries(FIELDS.map((k) => [k, RULES[k](values[k], values)]))
    setErrors(next)
    const form = e.currentTarget
    const notes = Object.fromEntries(ATTACHMENTS.map((k) => [k, fileProblem(k)])) as Record<Attachment, string>
    setFileNotes(notes)
    const firstBad = PAGE_ORDER.find((k) => (k in notes ? notes[k as Attachment] : next[k]))
    if (firstBad) {
      ;(document.getElementById(`cf-${firstBad}-box`) ?? document.getElementById(`cf-${firstBad}`))?.focus()
      return
    }
    const website = (form.elements.namedItem("website") as HTMLInputElement).value // spam trap, must stay empty
    if (website) return

    // The details reach Total Vastu over WhatsApp: open the chat now, inside the click, so browsers do not block it.
    const url = applicationWhatsAppUrl(values, links)
    const tab = window.open(url, "_blank")
    if (tab) tab.opener = null
    else window.location.href = url
    setSent(true)

    // Also keep a copy in the admin portal when the database is set up. Best effort: WhatsApp is the delivery, so a
    // failure here (logged on the server) never stops the applicant.
    const paths = Object.fromEntries(ATTACHMENTS.map((k) => [`${k}Path`, files[k]?.path]))
    submitApplication({ ...values, website, key: formKey, ...paths }).catch(() => {})
  }

  if (sent)
    return (
      <div ref={successRef} tabIndex={-1} className="mt-8 rounded-[14px] border border-[#e2e2e4] bg-white p-8 text-center outline-none">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f8ee] text-[28px] text-[#25d366]" aria-hidden="true">
          <i className="ph ph-whatsapp-logo"></i>
        </div>
        <h2 className="mt-4 text-xl font-semibold">One last step, {values.name.split(" ")[0]}: tap Send in WhatsApp</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          WhatsApp has opened with your details typed in a chat to Total Vastu. Your details reach us only after you tap <b>Send</b> there.
          Our team will then contact you on +91 {values.phone}.
        </p>
        <a
          href={applicationWhatsAppUrl(values, links)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#25d366] px-7 text-[16px] font-semibold text-white hover:bg-[#1ebe5b]"
        >
          <i className="ph ph-whatsapp-logo text-[20px]" aria-hidden="true"></i>
          WhatsApp did not open? Open it again
        </a>
        <button type="button" onClick={() => setSent(false)} className="mt-4 block w-full text-sm font-medium text-orange-600 hover:underline">
          Go back and edit my details
        </button>
      </div>
    )

  return (
    <form className="mt-8 flex flex-col gap-6" method="post" noValidate onSubmit={submit}>
      {section(
        "About you",
        "Your name as on your PAN card.",
        <>
          {field("name", "Full name", input("name", { type: "text", autoComplete: "name", autoCapitalize: "words", spellCheck: false, maxLength: LIMITS.name, placeholder: "Ananya Rao" }))}
          {field(
            "phone",
            "Mobile number",
            <div className="flex">
              <span className="flex h-11 items-center rounded-l-[10px] border border-r-0 border-[#e2e2e4] bg-cream px-3 text-[15px] text-slate-600" aria-hidden="true">+91</span>
              {input("phone", { type: "tel", inputMode: "numeric", autoComplete: "tel-national", placeholder: "98765 43210", className: `${INPUT} rounded-l-none` })}
            </div>,
          )}
          {field("age", "Age (years)", input("age", { type: "text", inputMode: "numeric", autoComplete: "off", placeholder: "35" }))}
          {field("experienceYears", "Experience in Vastu (years)", input("experienceYears", { type: "text", inputMode: "numeric", autoComplete: "off", placeholder: "8" }))}
          {field("qualification", "Qualification", input("qualification", { type: "text", maxLength: LIMITS.qualification, placeholder: "B.Arch; Diploma in Vastu Shastra" }), {
            full: true,
            hint: "Degrees, diplomas and Vastu certifications.",
          })}
          {field(
            "experienceDetails",
            "About your Vastu experience",
            <>
              <textarea
                id="cf-experienceDetails"
                name="experienceDetails"
                rows={4}
                value={values.experienceDetails}
                maxLength={LIMITS.experienceDetails}
                aria-invalid={errors.experienceDetails ? true : undefined}
                aria-describedby="cf-experienceDetails-err"
                onChange={(e) => update("experienceDetails", e.target.value)}
                placeholder="Kinds of properties you have worked on, methods you follow, notable projects"
                className={`${INPUT} h-auto py-2.5`}
              />
              <p className="mt-1 text-right text-xs text-slate-400" aria-hidden="true">
                {values.experienceDetails.length} / {LIMITS.experienceDetails}
              </p>
            </>,
            { full: true, optional: true },
          )}
          {attachment("photo", "Upload your photo", "A clear photo of your face (JPG, PNG or WEBP), up to 10 MB")}
          {attachment("resume", "Share your profile or resume", "PDF or photo (JPG, PNG, WEBP), up to 10 MB")}
        </>,
      )}

      {section(
        "Identity (KYC)",
        "Needed to verify you and for tax (TDS) on your payouts. Upload a copy of both cards.",
        <>
          {field("pan", "PAN", input("pan", { type: "text", autoComplete: "off", autoCapitalize: "characters", spellCheck: false, placeholder: "ABCPE1234F", className: `${INPUT} uppercase tracking-wider` }))}
          {field("aadhaar", "Aadhaar number", input("aadhaar", { type: "text", inputMode: "numeric", autoComplete: "off", placeholder: "12-digit number", className: `${INPUT} tracking-wider` }))}
          {attachment("panCard", "Upload your PAN card", "Photo or PDF of your PAN card, up to 10 MB")}
          {attachment(
            "aadhaarCard",
            "Upload your Aadhaar card",
            "Please upload your masked Aadhaar (shows only the last 4 digits), downloadable from myaadhaar.uidai.gov.in. Photo or PDF, up to 10 MB",
          )}
        </>,
      )}

      {section(
        "Bank account for payouts",
        "Your consultation fees are paid into this account. Stored encrypted.",
        <>
          {field("accountHolder", "Account holder name", input("accountHolder", { type: "text", autoComplete: "off", maxLength: LIMITS.accountHolder, placeholder: "As printed on your passbook" }))}
          {field("bankName", "Bank name", input("bankName", { type: "text", autoComplete: "off", maxLength: LIMITS.bankName, placeholder: "State Bank of India" }))}
          {field("accountNumber", "Account number", input("accountNumber", { type: "password", inputMode: "numeric", autoComplete: "off", placeholder: "9 to 18 digits", className: `${INPUT} tracking-wider` }))}
          {field(
            "accountNumberConfirm",
            "Confirm account number",
            input("accountNumberConfirm", { type: "text", inputMode: "numeric", autoComplete: "off", placeholder: "Type it again", className: `${INPUT} tracking-wider`, onPaste: (e) => e.preventDefault() }),
          )}
          {field("ifsc", "IFSC code", input("ifsc", { type: "text", autoComplete: "off", autoCapitalize: "characters", spellCheck: false, placeholder: "SBIN0001234", className: `${INPUT} uppercase tracking-wider` }), {
            hint: "Printed on your cheque book or passbook.",
          })}
        </>,
      )}

      <div>
        <label className="flex items-start gap-3 text-sm leading-5 text-slate-700">
          <input
            id="cf-consent"
            name="consent"
            type="checkbox"
            checked={values.consent === "yes"}
            onChange={(e) => update("consent", e.target.checked ? "yes" : "")}
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby="cf-consent-err"
            className="mt-0.5 h-4 w-4 shrink-0 accent-orange-600"
          />
          <span>
            I confirm these details are correct and I agree that Total Vastu may store and use them to verify my identity, onboard me as a consultant and pay
            me. <span className="text-orange-600" aria-hidden="true">*</span>
          </span>
        </label>
        <p id="cf-consent-err" role="alert" className="mt-1 pl-7 text-xs font-medium text-orange-600 empty:hidden">
          {errors.consent}
        </p>
      </div>

      {/* Spam trap: real people never see or fill this */}
      <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
        <label>
          Leave this empty
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div>
        {/* Same look as the landing page "Send message" button (.btn--primary .contact-form__submit in premium.css). */}
        <button
          type="submit"
          className="inline-flex min-h-[58px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border-2 border-transparent bg-[linear-gradient(180deg,#d9262d_0%,#c8161d_60%,#b31419_100%)] px-7 font-sans text-[17px] font-semibold leading-6 tracking-[0.005em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_10px_24px_-10px_rgba(200,22,29,0.6)] transition-[transform,box-shadow] duration-300 hover:-translate-y-px hover:bg-[linear-gradient(180deg,#c8161d,#a51218)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_16px_32px_-12px_rgba(200,22,29,0.7)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#f2b705] active:translate-y-px"
        >
          <span>Send details</span>
          <i className="ph ph-whatsapp-logo text-[20px]" aria-hidden="true"></i>
        </button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i>Send details opens WhatsApp with your details and links to your files typed in for you to send to Total Vastu. Your Aadhaar number is shown as its last 4 digits only.</p>
      </div>
    </form>
  )
}
