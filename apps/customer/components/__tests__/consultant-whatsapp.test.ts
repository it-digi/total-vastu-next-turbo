import { verhoeffValid, type Values } from "../consultant-form/rules"
import { applicationMessage, applicationWhatsAppUrl } from "../consultant-form/whatsapp"

const first11 = "23456789012"
const AADHAAR = first11 + [...Array(10).keys()].find((d) => verhoeffValid(first11 + d))
const v: Values = {
  name: "Ananya Rao",
  phone: "9876543211",
  age: "35",
  qualification: "B.Arch",
  experienceYears: "8",
  experienceDetails: "Homes & offices",
  pan: "ABCPE1234F",
  aadhaar: AADHAAR,
  accountHolder: "Ananya Rao",
  bankName: "State Bank of India",
  accountNumber: "112233445566",
  accountNumberConfirm: "112233445566",
  ifsc: "SBIN0001234",
  consent: "yes",
}

it("has every detail, with PAN and bank in full and Aadhaar masked", () => {
  const msg = applicationMessage(v)
  for (const part of ["Name: Ananya Rao", "Mobile: +91 9876543211", "Age: 35", "Qualification: B.Arch", "Experience in Vastu: 8 years", "About my experience: Homes & offices", "PAN: ABCPE1234F", `Aadhaar: XXXX XXXX ${AADHAAR.slice(-4)}`, "Account holder: Ananya Rao", "Bank: State Bank of India", "Account number: 112233445566", "IFSC: SBIN0001234"])
    expect(msg).toContain(part)
  expect(msg).not.toContain(AADHAAR)
})

it("leaves out the optional experience line when empty", () => {
  expect(applicationMessage({ ...v, experienceDetails: " " })).not.toContain("About my experience")
})

it("opens a chat to the Total Vastu WhatsApp number with the message typed in", () => {
  const url = new URL(applicationWhatsAppUrl(v))
  expect(url.origin + url.pathname).toBe("https://wa.me/919309005400")
  expect(url.searchParams.get("text")).toBe(applicationMessage(v))
})

it("adds the profile / resume link when a file is attached", () => {
  const link = "https://files.example/consultant-applications/x/resume.pdf?token=abc"
  expect(applicationMessage(v, link)).toContain(`*My profile / resume*\n${link}`)
  expect(applicationMessage(v)).not.toContain("resume")
})
