import { SITE } from "../../lib/site"
import type { Attachment, Values } from "./rules"

/** Private links to the uploaded files (valid 30 days). */
export type FileLinks = Partial<Record<Attachment, string>>

/**
 * The consultant form is delivered over WhatsApp: the applicant's own WhatsApp opens a chat to Total Vastu's number
 * with this message typed in, and they tap Send. PAN and bank details go in full (needed to pay them); Aadhaar is
 * masked to its last 4 digits because UIDAI rules forbid sharing full Aadhaar numbers over chat or email. WhatsApp chat
 * links cannot carry files, so the photo, PAN and Aadhaar cards and any profile / resume go in as private links
 * (valid 30 days). The Aadhaar card upload asks for the masked Aadhaar, so the link does not undo the masking.
 */
export function applicationMessage(v: Values, files: FileLinks = {}) {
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
    ...(files.panCard ? ["", "PAN card:", files.panCard] : []),
    ...(files.aadhaarCard ? ["", "Aadhaar card:", files.aadhaarCard] : []),
    "",
    "*Bank account for payouts*",
    `Account holder: ${v.accountHolder.trim().replace(/\s+/g, " ")}`,
    `Bank: ${v.bankName.trim().replace(/\s+/g, " ")}`,
    `Account number: ${v.accountNumber}`,
    `IFSC: ${v.ifsc}`,
    ...(files.photo ? ["", "*My photo*", files.photo] : []),
    ...(files.resume ? ["", "*My profile / resume*", files.resume] : []),
  ]
  return lines.join("\n")
}

/** wa.me link that opens a chat to Total Vastu with the application typed in (app on phones, WhatsApp Web on computers). */
export const applicationWhatsAppUrl = (v: Values, files: FileLinks = {}) => `${SITE.whatsapp}?text=${encodeURIComponent(applicationMessage(v, files))}`
