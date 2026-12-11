// Consultant onboarding form rules, shared by the browser (live feedback) and the server action (the real gate).

import { CLEAN as CONTACT_CLEAN, RULES as CONTACT_RULES } from "../landing/home/contact-rules"

export const FIELDS = [
  "name",
  "phone",
  "age",
  "qualification",
  "experienceYears",
  "experienceDetails",
  "pan",
  "aadhaar",
  "accountHolder",
  "bankName",
  "accountNumber",
  "accountNumberConfirm",
  "ifsc",
  "consent",
] as const
export type Field = (typeof FIELDS)[number]
export type Values = Record<Field, string>

export const LIMITS = { name: 60, qualification: 200, experienceDetails: 1000, accountHolder: 100, bankName: 100 } as const

/** PAN: 5 letters (the 4th is the holder type, P for a person), 4 digits, 1 letter. */
const PAN = /^[A-Z]{3}[PCHFATBLJG][A-Z][0-9]{4}[A-Z]$/
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/
/** Names on bank accounts: letters in any script plus the punctuation banks print ("M/s. A & B Co."). */
const ACCOUNT_NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’&/()-]*$/u

// Verhoeff check digit tables: the last Aadhaar digit is a Verhoeff checksum, which catches every single-digit typo
// and every swap of two neighbouring digits.
const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]

export function verhoeffValid(digits: string) {
  let c = 0
  ;[...digits].reverse().forEach((ch, i) => (c = D[c]![P[i % 8]![Number(ch)]!]!))
  return c === 0
}

const wholeNumber = (v: string) => (/^\d{1,3}$/.test(v) ? Number(v) : NaN)

/** Each rule returns an error message, or "" when the value is fine. */
export const RULES: Record<Field, (value: string, all: Values) => string> = {
  name: (v) => CONTACT_RULES.name(v),
  phone: (v) => CONTACT_RULES.phone(v),
  age: (v) => {
    if (!v) return "Please enter your age."
    const n = wholeNumber(v)
    if (Number.isNaN(n)) return "Enter your age in years, digits only."
    if (n < 18) return "You must be at least 18 years old."
    if (n > 100) return "Please enter your real age."
    return ""
  },
  qualification: (raw) => {
    const v = raw.trim()
    if (!v) return "Please enter your qualification."
    if (v.replace(/[^\p{L}]/gu, "").length < 2) return "Please describe your qualification in words."
    if (v.length > LIMITS.qualification) return `Qualification can be at most ${LIMITS.qualification} characters.`
    return ""
  },
  experienceYears: (v, all) => {
    if (!v) return "Please enter your years of experience in Vastu."
    const n = wholeNumber(v)
    if (Number.isNaN(n)) return "Enter whole years, digits only (0 if you are just starting)."
    if (n > 70) return "Please enter your real experience."
    const age = wholeNumber(all.age)
    if (!Number.isNaN(age) && n > age - 14) return "Experience looks too long for your age. Please check both."
    return ""
  },
  experienceDetails: (raw) => (raw.trim().length > LIMITS.experienceDetails ? `This can be at most ${LIMITS.experienceDetails} characters.` : ""),
  pan: (v) => {
    if (!v) return "Please enter your PAN."
    if (v.length !== 10) return "PAN has 10 characters, like ABCPE1234F."
    if (!PAN.test(v)) return "Enter a valid PAN, like ABCPE1234F (5 letters, 4 digits, 1 letter)."
    return ""
  },
  aadhaar: (v) => {
    if (!v) return "Please enter your Aadhaar number."
    if (v.length !== 12) return "Aadhaar has 12 digits."
    if (/^[01]/.test(v) || !verhoeffValid(v)) return "This is not a valid Aadhaar number. Please check the digits."
    return ""
  },
  accountHolder: (raw) => {
    const v = raw.trim()
    if (!v) return "Please enter the name on the bank account."
    if (v.length > LIMITS.accountHolder) return `Name can be at most ${LIMITS.accountHolder} characters.`
    if (!ACCOUNT_NAME.test(v) || v.replace(/[^\p{L}]/gu, "").length < 2) return "Enter the name exactly as the bank shows it, in letters."
    return ""
  },
  bankName: (raw) => {
    const v = raw.trim()
    if (!v) return "Please enter your bank's name."
    if (v.length > LIMITS.bankName) return `Bank name can be at most ${LIMITS.bankName} characters.`
    if (!ACCOUNT_NAME.test(v) || v.replace(/[^\p{L}]/gu, "").length < 2) return "Please enter the bank's name in letters."
    return ""
  },
  accountNumber: (v) => {
    if (!v) return "Please enter your bank account number."
    if (v.length < 9 || v.length > 18) return "Bank account numbers have 9 to 18 digits."
    if (/^0+$/.test(v)) return "Please enter your real account number."
    return ""
  },
  accountNumberConfirm: (v, all) => {
    if (!v) return "Please enter the account number again."
    if (v !== all.accountNumber) return "Account numbers do not match."
    return ""
  },
  ifsc: (v) => {
    if (!v) return "Please enter your branch's IFSC code."
    if (v.length !== 11) return "IFSC has 11 characters, like SBIN0001234."
    if (!IFSC.test(v)) return "Enter a valid IFSC: 4 letters, a zero, then 6 letters or digits (like SBIN0001234)."
    return ""
  },
  consent: (v) => (v === "yes" ? "" : "Please confirm to continue."),
}

/** Strips characters a field never accepts, while typing or pasting. */
export const CLEAN: Partial<Record<Field, (value: string) => string>> = {
  name: CONTACT_CLEAN.name,
  phone: CONTACT_CLEAN.phone,
  age: (v) => v.replace(/\D/g, "").slice(0, 3),
  experienceYears: (v) => v.replace(/\D/g, "").slice(0, 2),
  qualification: (v) => v.replace(/[\p{Cc}]/gu, "").replace(/^\s+/, "").replace(/\s{2,}/g, " ").slice(0, LIMITS.qualification),
  experienceDetails: (v) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/^\s+/, "").slice(0, LIMITS.experienceDetails), // eslint-disable-line no-control-regex
  pan: (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10),
  aadhaar: (v) => v.replace(/\D/g, "").slice(0, 12),
  accountHolder: (v) => v.replace(/^\s+/, "").replace(/\s{2,}/g, " ").slice(0, LIMITS.accountHolder),
  bankName: (v) => v.replace(/^\s+/, "").replace(/\s{2,}/g, " ").slice(0, LIMITS.bankName),
  accountNumber: (v) => v.replace(/\D/g, "").slice(0, 18),
  accountNumberConfirm: (v) => v.replace(/\D/g, "").slice(0, 18),
  ifsc: (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11),
}

// ---------- Attachments: photo, PAN card and Aadhaar card (required), profile / resume (optional) ----------
// Stored in the existing private `order-files` bucket (consultant-applications/<uuid>/<kind>.<ext>), which accepts
// PDF and images up to 10 MB. Listed in page order (the form focuses the first missing one).
export const ATTACHMENTS = ["photo", "resume", "panCard", "aadhaarCard"] as const
export type Attachment = (typeof ATTACHMENTS)[number]

const IMAGES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }
const PDF_OR_IMAGE: Record<string, string> = { "application/pdf": "pdf", ...IMAGES }

export const ATTACHMENT_INFO: Record<Attachment, { required: boolean; types: Record<string, string>; missing: string; wrongType: string }> = {
  photo: { required: true, types: IMAGES, missing: "Please upload your photo.", wrongType: "Please choose a photo (JPG, PNG or WEBP)." },
  resume: {
    required: false,
    types: PDF_OR_IMAGE,
    missing: "",
    wrongType: "Please attach a PDF or a photo (JPG, PNG or WEBP). For a Word file, save it as PDF first.",
  },
  panCard: { required: true, types: PDF_OR_IMAGE, missing: "Please upload your PAN card.", wrongType: "Please attach a photo or PDF of your PAN card (JPG, PNG, WEBP or PDF)." },
  aadhaarCard: {
    required: true,
    types: PDF_OR_IMAGE,
    missing: "Please upload your Aadhaar card.",
    wrongType: "Please attach a photo or PDF of your Aadhaar card (JPG, PNG, WEBP or PDF).",
  },
}
export const ATTACHMENT_TYPES = Object.fromEntries(ATTACHMENTS.map((k) => [k, ATTACHMENT_INFO[k].types])) as Record<Attachment, Record<string, string>>
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
export const ATTACHMENT_PATH = Object.fromEntries(
  ATTACHMENTS.map((k) => [k, new RegExp(`^consultant-applications/${UUID}/${k}\\.(${[...new Set(Object.values(ATTACHMENT_TYPES[k]))].join("|")})$`)]),
) as Record<Attachment, RegExp>
export const isAttachment = (v: unknown): v is Attachment => (ATTACHMENTS as readonly unknown[]).includes(v)

/** An error message for a chosen file, or "" when it can be uploaded. */
export function attachmentError(kind: Attachment, file: { type: string; size: number }) {
  if (!ATTACHMENT_TYPES[kind][file.type]) return ATTACHMENT_INFO[kind].wrongType
  if (file.size === 0) return "This file is empty. Please choose another."
  if (file.size > ATTACHMENT_MAX_BYTES) return "This file is larger than 10 MB. Please choose a smaller file."
  return ""
}
