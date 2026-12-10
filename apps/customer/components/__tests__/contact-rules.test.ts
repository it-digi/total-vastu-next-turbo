import { CLEAN, RULES, suggestEmail } from "../landing/home/contact-rules"
import type { Field } from "../landing/home/contact-rules"

const LETTERS_ONLY = "Use letters only, with a single space, hyphen, apostrophe or dot between parts."
const BAD_EMAIL = "Enter a valid email like name@gmail.com."
const REAL_NAME = "Please enter your real name."
const REAL_PHONE = "Please enter your real mobile number."

it.each<[Field, string, string]>([
  // Name: letters in any script, real-looking
  ["name", "   ", "Please enter your name."],
  ["name", "A", "Please enter your full name."],
  ["name", "R2D2", "Name cannot have numbers."],
  ["name", "Asha ४", "Name cannot have numbers."],
  ["name", "Asha@Rao", LETTERS_ONLY],
  ["name", "Asha--Rao", LETTERS_ONLY],
  ["name", "-Asha", LETTERS_ONLY],
  ["name", "Asha_Rao", LETTERS_ONLY],
  ["name", "😀 Asha", LETTERS_ONLY],
  ["name", "asdf", REAL_NAME],
  ["name", "Test", REAL_NAME],
  ["name", "aaaa", REAL_NAME],
  ["name", "Ashaaaaa", REAL_NAME],
  ["name", "A b c d e f g", "Name has too many words."],
  ["name", "A".repeat(61), "Name can be at most 60 characters."],
  // Phone: Indian mobile, not a made-up pattern
  ["phone", "", "Please enter your mobile number."],
  ["phone", "98765abc10", "Mobile number can have digits only."],
  ["phone", "98765", "Enter all 10 digits of your mobile number."],
  ["phone", "5876543210", "Indian mobile numbers start with 6, 7, 8 or 9."],
  ["phone", "9999999999", REAL_PHONE],
  ["phone", "9898989898", REAL_PHONE],
  ["phone", "9000000001", REAL_PHONE],
  ["phone", "9876543210", REAL_PHONE],
  ["phone", "6789012345", REAL_PHONE],
  // Email: valid, real, not throwaway, no obvious typo
  ["email", "", "Please enter your email address."],
  ["email", "a b@gmail.com", "Email cannot have spaces."],
  ["email", ".a@gmail.com", BAD_EMAIL],
  ["email", "a.@gmail.com", BAD_EMAIL],
  ["email", "a..b@gmail.com", BAD_EMAIL],
  ["email", "a@b@gmail.com", BAD_EMAIL],
  ["email", "a@gmail", BAD_EMAIL],
  ["email", "a@-gmail.com", BAD_EMAIL],
  ["email", "a@gmail.c", BAD_EMAIL],
  ["email", "a@gmail.123", BAD_EMAIL],
  ["email", "a@[192.168.0.1]", BAD_EMAIL],
  ["email", `${"a".repeat(65)}@gmail.com`, BAD_EMAIL],
  ["email", "asha@example.com", "Please use your own email address, not an example one."],
  ["email", "asha@site.test", "Please use your own email address, not an example one."],
  ["email", "asha@mailinator.com", "Temporary email addresses are not accepted. Please use your regular email."],
  ["email", "asha@10minutemail.com", "Temporary email addresses are not accepted. Please use your regular email."],
  ["email", "asha@gmial.com", "Did you mean asha@gmail.com?"],
  ["email", "asha@gmail.co", "Did you mean asha@gmail.com?"],
  ["email", "asha@yahooo.com", "Did you mean asha@yahoo.com?"],
  ["email", "asha@hotmial.com", "Did you mean asha@hotmail.com?"],
  ["email", "asha@company.con", "Did you mean asha@company.com?"],
  // Topic must be one of the offered options
  ["topic", "", "Please choose one option."],
  ["topic", "Buy my pills", "Please choose one of the options."],
  // Message: words, not noise, links or code
  ["message", "short", "Please write at least 10 characters."],
  ["message", "1234567890123", "Please describe your question in words."],
  ["message", "aaaaaaaaaaaaaaa", "Please write a real message."],
  ["message", "Visit https://spam.example now please", "Links and code are not allowed. Please describe your question in words."],
  ["message", "Check www.cheap-pills.biz for my home", "Links and code are not allowed. Please describe your question in words."],
  ["message", "<script>alert('hello there')</script>", "Links and code are not allowed. Please describe your question in words."],
  ["message", "x".repeat(1001), "Message can be at most 1000 characters."],
])("%s %j is rejected", (field, value, error) => {
  expect(RULES[field](value)).toBe(error)
})

it.each<[Field, string]>([
  ["name", "  Mary-Jane O'Brien  "],
  ["name", "A. R. Rahman"],
  ["name", "José Martínez"],
  ["name", "आशा राव"],
  ["name", "முருகன்"],
  ["name", "সৌরভ গাঙ্গুলী"],
  ["name", "Sachin Tendulkar Jr."],
  ["name", "D’Souza"],
  ["phone", "9812345670"],
  ["phone", "7012345678"],
  ["phone", "6000123456"],
  ["email", "a.b+c@mail.company.co.in"],
  ["email", "asha.rao@gmail.com"],
  ["email", "ASHA@Outlook.com"],
  ["email", "asha@email.com"],
  ["email", "asha@mail.com"],
  ["email", "asha@yahoo.co.uk"],
  ["email", "asha@aon.com"],
  ["email", "o'brien@company.ie"],
  ["topic", "Something else"],
  ["message", "Please call me about my new flat in Pune."],
  ["message", "मेरे घर के वास्तु के बारे में जानकारी चाहिए"],
])("%s %j is accepted", (field, value) => {
  expect(RULES[field](value)).toBe("")
})

it("suggests the intended provider only for clear typos", () => {
  expect(suggestEmail("a@gamil.com")).toBe("a@gmail.com")
  expect(suggestEmail("a@outlok.com")).toBe("a@outlook.com")
  expect(suggestEmail("a@gmail.com")).toBe("")
  expect(suggestEmail("a@mycompany.in")).toBe("")
})

it("cleans pasted numbers, names and spaces", () => {
  expect(CLEAN.phone!("098765 43210")).toBe("9876543210")
  expect(CLEAN.phone!("+91-98123 45670")).toBe("9812345670")
  expect(CLEAN.phone!("9123456789")).toBe("9123456789") // starts with 91 but is already 10 digits
  expect(CLEAN.name!(" Asha1  Rao@")).toBe("Asha Rao")
  expect(CLEAN.name!("--Asha''s")).toBe("Asha's")
  expect(CLEAN.name!("आशा_राव😀")).toBe("आशाराव")
  expect(CLEAN.name!("x".repeat(80))).toHaveLength(60)
  expect(CLEAN.email!(" a @b.com ")).toBe("a@b.com")
  expect(CLEAN.message!("   hello")).toBe("hello")
  expect(CLEAN.message!("hi\u0000there\u0007")).toBe("hithere")
})
