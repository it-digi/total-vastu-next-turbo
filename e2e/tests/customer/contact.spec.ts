import { randomUUID } from "node:crypto"
import { expect, test } from "../../fixtures"
import { ContactFormPage, type Enquiry } from "../../pages/contact-form.page"
import { URLS } from "../../support/env"

type Email = { from: string; to: string; reply_to: string; subject: string; html: string; text: string }

const sentEmails = async (): Promise<Email[]> => (await fetch(`${URLS.ai}/__emails`)).json() as Promise<Email[]>

const enquiry = (over: Partial<Enquiry> = {}): Enquiry => ({
  name: "Asha Rao",
  phone: "9812345670",
  email: "asha.rao@gmail.com",
  topic: "Home Vastu solution",
  message: "Please call me about my new flat.",
  ...over,
})

test.describe("landing page: send message", () => {
  test("a valid enquiry is emailed to the team with the visitor as reply-to", async ({ anonymous }) => {
    const form = new ContactFormPage(await anonymous())
    await form.open(randomUUID())
    await form.fill(enquiry())
    await form.send.click()
    await expect(form.thanks).toBeVisible()

    const [email, ...rest] = await sentEmails()
    expect(rest).toEqual([])
    expect(email).toMatchObject({ to: "inbox@totalvastu.test", reply_to: "asha.rao@gmail.com", subject: "New enquiry from Asha Rao | Total Vastu" })
    for (const part of ["Asha Rao", "+91 9812345670", "Home Vastu solution", "Please call me about my new flat."]) {
      expect(email!.html).toContain(part)
      expect(email!.text).toContain(part)
    }
  })

  test("an incomplete form is explained and nothing is sent", async ({ anonymous }) => {
    const form = new ContactFormPage(await anonymous())
    await form.open(randomUUID())
    await form.send.click()
    await expect(form.name).toBeFocused()
    await expect(form.page.getByText("Please choose one option.")).toBeVisible()
    expect(await sentEmails()).toEqual([])
  })

  test("a mail outage keeps the visitor's text so they can retry", async ({ anonymous }) => {
    const form = new ContactFormPage(await anonymous())
    await form.open(randomUUID())
    await form.fill(enquiry({ message: "e2e-mail-down, please try later" }))
    await form.send.click()
    await expect(form.status).toContainText("we could not send your message")
    await expect(form.message).toHaveValue("e2e-mail-down, please try later")
  })

  test("a second message within a minute is refused", async ({ anonymous }) => {
    const form = new ContactFormPage(await anonymous())
    await form.open(randomUUID())
    await form.fill(enquiry())
    await form.send.click()
    await form.page.getByRole("button", { name: "Send another message" }).click()
    await form.fill(enquiry())
    await form.send.click()
    await expect(form.status).toContainText("wait a minute")
    expect(await sentEmails()).toHaveLength(1)
  })

  test("a bot that fills the hidden field is thanked but nothing is sent", async ({ anonymous }) => {
    const form = new ContactFormPage(await anonymous())
    await form.open(randomUUID())
    await form.fill(enquiry())
    await form.trap.fill("https://spam.example", { force: true })
    await form.send.click()
    await expect(form.thanks).toBeVisible()
    expect(await sentEmails()).toEqual([])
  })
})
