import { SITE } from "../../lib/site"
import type { Values } from "./rules"

/**
 * The consultant form is delivered over WhatsApp: the applicant's own WhatsApp opens a chat to Total Vastu's number
 * with this message typed in, and they tap Send. PAN and bank details go in full (needed to pay them); Aadhaar is
 * masked to its last 4 digits because UIDAI rules forbid sharing full Aadhaar numbers over chat or email. WhatsApp chat
 * links cannot carry files, so an attached profile / resume goes in as a private download link (valid 30 days).
 */
export function applicationMessage(v: Values, resumeUrl?: string) {
  const years = `${v.experienceYears} ${v.experienceYears === "1" ? "year" : "years"}`
  const lines = [
    "Hello Total Vastu, I would like to join as a Vastu consultant. My details:",
    "",
    "*About me*",
    `Name: ${v.name}`,
    `Mobile: +91 ${v.phone}`,
    `Age: ${v.age}`,
    `Qualification: ${v.qualification}`,
    `Experience in Vastu: ${years}`,
    ...(v.experienceDetails.trim() ? [`About my experience: ${v.experienceDetails.trim()}`] : []),
    "",
    "*Identity (KYC)*",
    `PAN: ${v.pan}`,
    `Aadhaar: XXXX XXXX ${v.aadhaar.slice(-4)}`,
    "",
    "*Bank account for payouts*",
    `Account holder: ${v.accountHolder.trim().replace(/\s+/g, " ")}`,
    `Bank: ${v.bankName.trim().replace(/\s+/g, " ")}`,
    `Account number: ${v.accountNumber}`,
    `IFSC: ${v.ifsc}`,
    ...(resumeUrl ? ["", "*My profile / resume*", resumeUrl] : []),
  ]
  return lines.join("\n")
}

/** wa.me link that opens a chat to Total Vastu with the application typed in (app on phones, WhatsApp Web on computers). */
export const applicationWhatsAppUrl = (v: Values, resumeUrl?: string) => `${SITE.whatsapp}?text=${encodeURIComponent(applicationMessage(v, resumeUrl))}`
