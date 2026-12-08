import { CLEAN, RULES } from "../landing/home/contact-rules"
import type { Field } from "../landing/home/contact-rules"

it.each<[Field, string, string]>([
  ["name", "   ", "Please enter your name."],
  ["name", "A", "Name is too short."],
  ["name", "R2D2", "Use letters only. Numbers and symbols are not allowed."],
  ["phone", "", "Please enter your mobile number."],
  ["phone", "98765abc10", "Mobile number can have digits only."],
  ["phone", "98765", "Enter all 10 digits of your mobile number."],
  ["phone", "5876543210", "Indian mobile numbers start with 6, 7, 8 or 9."],
  ["email", "", "Please enter your email address."],
  ["email", "a b@example.com", "Email cannot have spaces."],
  ["email", ".a@example.com", "Enter a valid email like name@example.com."],
  ["email", "a.@example.com", "Enter a valid email like name@example.com."],
  ["email", "a@example", "Enter a valid email like name@example.com."],
  ["topic", "", "Please choose one option."],
  ["message", "short", "Please write at least 10 characters."],
])("%s %j is rejected", (field, value, error) => {
  expect(RULES[field](value)).toBe(error)
})

it.each<[Field, string]>([
  ["name", "  Mary-Jane O'Brien  "],
  ["phone", "9876543210"],
  ["email", "a.b+c@mail.example.co.in"],
])("%s %j is accepted", (field, value) => {
  expect(RULES[field](value)).toBe("")
})

it("cleans pasted numbers and spaces", () => {
  expect(CLEAN.phone!("098765 43210")).toBe("9876543210")
  expect(CLEAN.phone!("9123456789")).toBe("9123456789") // starts with 91 but is already 10 digits
  expect(CLEAN.email!(" a @b.com ")).toBe("a@b.com")
  expect(CLEAN.message!("   hello")).toBe("hello")
})
