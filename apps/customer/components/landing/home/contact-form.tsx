"use client"

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { sendEnquiry } from "../../../app/actions/contact"
import { CLEAN, FIELDS, LIMITS, RULES, TOPICS, type Field } from "./contact-rules"

const EMPTY: Record<Field, string> = { name: "", phone: "", email: "", topic: "", message: "" }

export function ContactForm() {
  const [values, setValues] = useState(EMPTY)
  // A field is in here once it has been checked: "" means it passed.
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [status, setStatus] = useState("")
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const successRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (sent) successRef.current?.focus()
  }, [sent])

  const check = (key: Field, value = values[key]) => setErrors((e) => ({ ...e, [key]: RULES[key](value) }))

  const field = (key: Field) => ({
    id: `cf-${key}`,
    name: key,
    value: values[key],
    required: true,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": key === "message" ? "cf-message-err cf-count" : `cf-${key}-err`,
    onChange: (e: { target: { value: string } }) => {
      const value = CLEAN[key]?.(e.target.value) ?? e.target.value
      setValues((v) => ({ ...v, [key]: value }))
      if (errors[key] || key === "topic") check(key, value)
    },
    onBlur: () => {
      if (values[key].trim()) check(key)
    },
  })

  const wrap = (key: Field, label: string, control: ReactNode, full = true) => {
    const state = errors[key] ? " is-invalid" : errors[key] === "" && values[key].trim() ? " is-valid" : ""
    const error = (
      <p className="field__error" id={`cf-${key}-err`} role="alert">
        {errors[key]}
      </p>
    )
    return (
      <div className={`field${full ? " field--full" : ""}${state}`}>
        <label htmlFor={`cf-${key}`}>
          {label} <span aria-hidden="true">*</span>
        </label>
        {control}
        {key === "message" ? (
          <div className="field__meta">
            {error}
            <span className="field__count" id="cf-count" aria-hidden="true">
              {values.message.length} / {LIMITS.message}
            </span>
          </div>
        ) : (
          error
        )}
      </div>
    )
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sending) return
    setStatus("")

    const next = Object.fromEntries(FIELDS.map((k) => [k, RULES[k](values[k])]))
    setErrors(next)
    const firstBad = FIELDS.find((k) => next[k])
    const form = e.currentTarget
    if (firstBad) {
      ;(form.elements.namedItem(firstBad) as HTMLElement).focus()
      return
    }

    setSending(true)
    try {
      const website = (form.elements.namedItem("website") as HTMLInputElement).value // spam trap, must stay empty
      const result = await sendEnquiry({ ...values, website })
      if (result.ok) setSent(true)
      else if (result.field) {
        // The server's checks (e.g. the email domain cannot receive mail) are shown on the field itself.
        setErrors((errs) => ({ ...errs, [result.field!]: result.error }))
        ;(form.elements.namedItem(result.field) as HTMLElement | null)?.focus()
      } else setStatus(result.error)
    } catch {
      setStatus("Could not reach the server. Check your internet and try again, or call us.")
    } finally {
      setSending(false)
    }
  }

  if (sent)
    return (
      <div className="form-success" ref={successRef} tabIndex={-1}>
        <i className="ph ph-check-circle" aria-hidden="true"></i>
        <h3>Thank you, we got your message</h3>
        <p>A Vastu expert will contact you within one working day.</p>
        <button
          className="btn btn--outline btn--sm"
          type="button"
          onClick={() => {
            setValues(EMPTY)
            setErrors({})
            setSent(false)
          }}
        >
          Send another message
        </button>
      </div>
    )

  return (
    <form className="contact-form" method="post" noValidate onSubmit={submit}>
      <div className="form-grid">
        {wrap("name", "Full name", <input {...field("name")} type="text" autoComplete="name" autoCapitalize="words" spellCheck={false} maxLength={LIMITS.name} placeholder="Ananya Rao" />, false)}
        {wrap(
          "phone",
          "Mobile number",
          <div className="field__phone">
            <span className="field__prefix" aria-hidden="true">+91</span>
            {/* No maxLength: it would cut a pasted "+91 ..." number before it is cleaned. */}
            <input {...field("phone")} type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" placeholder="98765 43210" />
          </div>,
          false,
        )}
        {wrap("email", "Email address", <input {...field("email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={LIMITS.email} placeholder="you@email.com" />)}
        {wrap(
          "topic",
          "I need help with",
          <select {...field("topic")}>
            <option value="">Choose a topic</option>
            {TOPICS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>,
        )}
        {wrap("message", "Your message", <textarea {...field("message")} rows={4} maxLength={LIMITS.message} placeholder="Briefly describe your property and what you would like help with" />)}
      </div>

      {/* Spam trap: real people never see or fill this */}
      <div className="hp" aria-hidden="true">
        <label>
          Leave this empty
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <button className={`btn btn--primary btn--block contact-form__submit${sending ? " is-loading" : ""}`} type="submit" disabled={sending} aria-busy={sending}>
        <span className="btn__label">{sending ? "Sending..." : "Send message"}</span>
        <i className={`ph ${sending ? "ph-circle-notch" : "ph-paper-plane-tilt"}`} aria-hidden="true"></i>
      </button>
      <p className="form-note"><i className="ph ph-shield-check" aria-hidden="true"></i>Your details are only used to contact you about your enquiry.</p>
      <p className={`form-status${status ? " is-error" : ""}`} role="status" aria-live="polite">
        {status}
      </p>
    </form>
  )
}
