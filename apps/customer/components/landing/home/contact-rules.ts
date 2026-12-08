export const FIELDS = ["name", "phone", "email", "topic", "message"] as const
export type Field = (typeof FIELDS)[number]

export const TOPICS = ["Home Vastu report", "Talk to a Vastu consultant", "Industrial or commercial Vastu", "Something else"]

const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/

/** Each rule returns an error message, or "" when the value is fine. */
export const RULES: Record<Field, (value: string) => string> = {
  name: (raw) => {
    const v = raw.trim().replace(/\s+/g, " ")
    if (!v) return "Please enter your name."
    if (v.length < 2) return "Name is too short."
    if (!/^[A-Za-z\p{Script=Devanagari}][A-Za-z\p{Script=Devanagari} .'-]*$/u.test(v)) return "Use letters only. Numbers and symbols are not allowed."
    return ""
  },
  phone: (v) => {
    if (!v) return "Please enter your mobile number."
    if (!/^\d+$/.test(v)) return "Mobile number can have digits only."
    if (v.length !== 10) return "Enter all 10 digits of your mobile number."
    if (!/^[6-9]/.test(v)) return "Indian mobile numbers start with 6, 7, 8 or 9."
    if (/^(\d)\1{9}$/.test(v)) return "Please enter a valid mobile number."
    return ""
  },
  email: (v) => {
    if (!v) return "Please enter your email address."
    if (/\s/.test(v)) return "Email cannot have spaces."
    if (!EMAIL.test(v) || v.includes("..") || v.startsWith(".") || v.includes(".@")) return "Enter a valid email like name@example.com."
    return ""
  },
  topic: (v) => (v ? "" : "Please choose one option."),
  message: (raw) => {
    const v = raw.trim()
    if (!v) return "Please write your message. Blank spaces are not accepted."
    if (v.length < 10) return "Please write at least 10 characters."
    return ""
  },
}

/** Strips characters a field never accepts, while typing or pasting. */
export const CLEAN: Partial<Record<Field, (value: string) => string>> = {
  name: (v) => v.replace(/[^A-Za-z\p{Script=Devanagari} .'-]/gu, "").replace(/^\s+/, "").replace(/\s{2,}/g, " "),
  phone: (v) => {
    let digits = v.replace(/\D/g, "")
    // Pasted "+91 98765 43210" or "098765 43210": drop the country code or leading zero.
    if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2)
    if (digits.length > 10 && digits.startsWith("0")) digits = digits.slice(1)
    return digits.slice(0, 10)
  },
  email: (v) => v.replace(/\s/g, ""),
  message: (v) => v.replace(/^\s+/, ""),
}
