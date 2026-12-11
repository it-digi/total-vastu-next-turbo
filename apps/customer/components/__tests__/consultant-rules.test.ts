import { CLEAN, FIELDS, RULES, verhoeffValid, type Field, type Values } from "../consultant-form/rules"

/** A 12-digit Aadhaar-shaped number with a correct Verhoeff check digit (not a real person's number). */
function aadhaarWithCheckDigit(first11: string) {
  for (let d = 0; d < 10; d++) if (verhoeffValid(first11 + d)) return first11 + d
  throw new Error("no check digit")
}
const AADHAAR = aadhaarWithCheckDigit("23456789012")

const GOOD: Values = {
  name: "Ananya Rao",
  phone: "9876543211",
  age: "35",
  qualification: "B.Arch; Diploma in Vastu Shastra",
  experienceYears: "8",
  experienceDetails: "",
  pan: "ABCPE1234F",
  aadhaar: AADHAAR,
  accountHolder: "M/s. Rao & Sons",
  bankName: "State Bank of India",
  accountNumber: "123456789012",
  accountNumberConfirm: "123456789012",
  ifsc: "SBIN0001234",
  consent: "yes",
}

it("accepts a complete, valid application", () => {
  expect(FIELDS.map((k) => RULES[k](GOOD[k], GOOD)).filter(Boolean)).toEqual([])
})

it.each<[Field, string, string]>([
  ["age", "", "Please enter your age."],
  ["age", "17", "You must be at least 18 years old."],
  ["age", "120", "Please enter your real age."],
  ["experienceYears", "", "Please enter your years of experience in Vastu."],
  ["experienceYears", "30", "Experience looks too long for your age. Please check both."],
  ["qualification", "  ", "Please enter your qualification."],
  ["qualification", "12", "Please describe your qualification in words."],
  ["pan", "ABCPE1234", "PAN has 10 characters, like ABCPE1234F."],
  ["pan", "ABCDE12345", "Enter a valid PAN, like ABCPE1234F (5 letters, 4 digits, 1 letter)."],
  ["pan", "ABCXE1234F", "Enter a valid PAN, like ABCPE1234F (5 letters, 4 digits, 1 letter)."],
  ["aadhaar", "12345", "Aadhaar has 12 digits."],
  ["aadhaar", `1${AADHAAR.slice(1)}`, "This is not a valid Aadhaar number. Please check the digits."],
  ["accountNumber", "12345678", "Bank account numbers have 9 to 18 digits."],
  ["accountNumber", "000000000", "Please enter your real account number."],
  ["accountNumberConfirm", "123456789013", "Account numbers do not match."],
  ["ifsc", "SBIN1001234", "Enter a valid IFSC: 4 letters, a zero, then 6 letters or digits (like SBIN0001234)."],
  ["accountHolder", "12345", "Enter the name exactly as the bank shows it, in letters."],
  ["consent", "", "Please confirm to continue."],
])("%s %j -> %s", (field, value, error) => {
  expect(RULES[field](value, { ...GOOD, [field]: value })).toBe(error)
})

it("catches a single wrong digit and a swap of neighbouring digits in Aadhaar", () => {
  const typo = AADHAAR.slice(0, 5) + ((Number(AADHAAR[5]) + 1) % 10) + AADHAAR.slice(6)
  const swapped = AADHAAR.slice(0, 3) + AADHAAR[4] + AADHAAR[3] + AADHAAR.slice(5)
  expect(verhoeffValid(typo)).toBe(false)
  expect(verhoeffValid(swapped)).toBe(false)
})

it("cleans pasted and typed values", () => {
  expect(CLEAN.pan!(" abcpe 1234f ")).toBe("ABCPE1234F")
  expect(CLEAN.aadhaar!("2345 6789 0123 99")).toBe("234567890123")
  expect(CLEAN.ifsc!("sbin-000 1234")).toBe("SBIN0001234")
  expect(CLEAN.accountNumber!("1234 5678 9012")).toBe("123456789012")
  expect(CLEAN.age!("3a5")).toBe("35")
})
