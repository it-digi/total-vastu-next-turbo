import { randomUUID } from "node:crypto"
import { expect, test } from "../../fixtures/edge"
import { ContactFormPage, type Enquiry } from "../../pages/contact-form.page"
import { URLS } from "../../support/env"

type Email = { reply_to: string; subject: string; html: string; text: string }
const sentEmails = async (): Promise<Email[]> => (await fetch(`${URLS.ai}/__emails`)).json() as Promise<Email[]>

const good = (over: Partial<Enquiry> = {}): Enquiry => ({ name: "Asha Rao", phone: "9876543210", email: "asha@example.com", topic: "Home Vastu report", message: "Please call me about my new flat.", ...over })

type Field = "name" | "phone" | "email" | "message"
const error = (form: ContactFormPage, key: Field) => form.page.locator(`#cf-${key}-err`)

async function open({ anonymous }: { anonymous: () => Promise<import("@playwright/test").Page> }) {
  const form = new ContactFormPage(await anonymous())
  await form.open(randomUUID())
  return form
}

test.describe("contact form: each field's rules", () => {
  const BAD: [Field, string, string][] = [
    ["name", "A", "Name is too short."],
    ["name", "-Asha", "Use letters only. Numbers and symbols are not allowed."],
    ["name", "'Asha", "Use letters only. Numbers and symbols are not allowed."],
    ["phone", "12345", "Enter all 10 digits of your mobile number."],
    ["phone", "98765432", "Enter all 10 digits of your mobile number."],
    ["phone", "5876543210", "Indian mobile numbers start with 6, 7, 8 or 9."],
    ["phone", "9999999999", "Please enter a valid mobile number."],
    ["phone", "7777777777", "Please enter a valid mobile number."],
    ["email", "plainaddress", "Enter a valid email like name@example.com."],
    ["email", "a@b", "Enter a valid email like name@example.com."],
    ["email", "a@@b.com", "Enter a valid email like name@example.com."],
    ["email", "a..b@c.com", "Enter a valid email like name@example.com."],
    ["email", ".a@c.com", "Enter a valid email like name@example.com."],
    ["email", "a.@c.com", "Enter a valid email like name@example.com."],
    ["email", "a@-c.com", "Enter a valid email like name@example.com."],
    ["email", "a@c.c", "Enter a valid email like name@example.com."],
    ["email", "a@c..com", "Enter a valid email like name@example.com."],
    ["message", "too short", "Please write at least 10 characters."],
  ]
  for (const [key, value, message] of BAD) {
    test(`${key} ${JSON.stringify(value)} is explained when the field is left`, async ({ anonymous }) => {
      const form = await open({ anonymous })
      const field = { name: form.name, phone: form.phone, email: form.email, message: form.message }[key]
      await field.fill(value)
      await field.blur()
      await expect(error(form, key)).toHaveText(message)
      await expect(field).toHaveAttribute("aria-invalid", "true")
    })
  }

  const GOOD_EMAILS = ["a@b.co", "first.last+tag@sub.example.org", "x_y-z@e-xample.in", "UPPER@EXAMPLE.COM"]
  for (const value of GOOD_EMAILS) {
    test(`email ${value} is accepted`, async ({ anonymous }) => {
      const form = await open({ anonymous })
      await form.email.fill(value)
      await form.email.blur()
      await expect(error(form, "email")).toHaveText("")
    })
  }

  test("characters a field never accepts are dropped while typing", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.name.pressSequentially("Asha123 Rao!")
    await expect(form.name).toHaveValue("Asha Rao")
    await form.phone.pressSequentially("98a76-54 32x10")
    await expect(form.phone).toHaveValue("9876543210")
    await form.email.pressSequentially("a s ha@exam ple.com")
    await expect(form.email).toHaveValue("asha@example.com")
  })

  test("a pasted +91 or leading-zero number is cleaned to ten digits", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.phone.fill("+91 98765 43210")
    await expect(form.phone).toHaveValue("9876543210")
    await form.phone.fill("098765 43210")
    await expect(form.phone).toHaveValue("9876543210")
  })

  test("a Devanagari name is welcome", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.name.fill("आशा राव")
    await form.name.blur()
    await expect(error(form, "name")).toHaveText("")
  })

  test("name stops at 60 characters and the message at 1000, with a live counter", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.name.fill("A".repeat(80))
    await expect(form.name).toHaveValue("A".repeat(60))
    await form.message.fill("m".repeat(1200))
    await expect(form.message).toHaveValue("m".repeat(1000))
    await expect(form.page.getByText("1000 / 1000")).toBeVisible()
  })
})

test.describe("contact form: submitting", () => {
  test("an empty form shows every error, focuses the first one and sends nothing", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.send.click()
    await expect(form.name).toBeFocused()
    for (const key of ["name", "phone", "email", "topic", "message"]) await expect(form.page.locator(`#cf-${key}-err`)).not.toHaveText("")
    expect(await sentEmails()).toEqual([])
  })

  test("a message of spaces only is refused with its own wording", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.fill(good({ message: "x" }))
    await form.message.fill("            ")
    await form.send.click()
    await expect(error(form, "message")).toHaveText("Please write your message. Blank spaces are not accepted.")
    expect(await sentEmails()).toEqual([])
  })

  test("only the invalid field blocks the send: with one bad field the focus goes to it", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.fill(good({ email: "nope" }))
    await form.send.click()
    await expect(form.email).toBeFocused()
    expect(await sentEmails()).toEqual([])
  })

  test("the error disappears as soon as the field is corrected", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.fill(good({ phone: "123" }))
    await form.send.click()
    await expect(error(form, "phone")).not.toHaveText("")
    await form.phone.fill("9876543210")
    await expect(error(form, "phone")).toHaveText("")
  })

  test("markup in the message reaches the team as text, not as markup", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.fill(good({ message: "<script>alert('x')</script> <img src=x onerror=alert(1)> hello" }))
    await form.send.click()
    await expect(form.thanks).toBeVisible()
    const [email] = await sentEmails()
    expect(email!.html).not.toContain("<script>alert")
    expect(email!.html).not.toContain("<img src=x")
    expect(email!.text).toContain("alert('x')")
  })

  test("a double click on Send sends one email", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.fill(good())
    await form.send.dblclick()
    await expect(form.thanks).toBeVisible()
    expect(await sentEmails()).toHaveLength(1)
  })

  test("after the thank-you, Send another message gives an empty form", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.fill(good())
    await form.send.click()
    await form.page.getByRole("button", { name: "Send another message" }).click()
    for (const field of [form.name, form.phone, form.email, form.message]) await expect(field).toHaveValue("")
    await expect(form.topic).toHaveValue("")
  })

  const TOPICS = ["Home Vastu report", "Talk to a Vastu consultant", "Industrial or commercial Vastu", "Something else"]
  for (const topic of TOPICS) {
    test(`topic "${topic}" is carried in the email`, async ({ anonymous }) => {
      const form = await open({ anonymous })
      await form.fill(good({ topic }))
      await form.send.click()
      await expect(form.thanks).toBeVisible()
      const [email] = await sentEmails()
      expect(email!.text).toContain(topic)
    })
  }

  test("a name with extra spaces is tidied in the subject line", async ({ anonymous }) => {
    const form = await open({ anonymous })
    await form.fill(good({ name: "Asha   Rao" }))
    await form.send.click()
    await expect(form.thanks).toBeVisible()
    expect((await sentEmails())[0]!.subject).toBe("New enquiry from Asha Rao | Total Vastu")
  })
})
