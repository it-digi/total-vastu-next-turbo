import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { sendEnquiry } from "../../app/actions/contact"
import { ContactForm } from "../landing/home/contact-form"
import { LandingPage } from "../landing/landing-page"
import { SOLUTION_HREF } from "../landing/home/links"

jest.mock("../../app/actions/contact", () => ({ sendEnquiry: jest.fn() }))
jest.mock("next/font/google", () => ({ Poppins: () => ({ variable: "poppins" }), Fraunces: () => ({ variable: "fraunces" }) }))

beforeEach(() => {
  jest.mocked(sendEnquiry).mockReset()
  class IO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.assign(window, { IntersectionObserver: IO })
  window.matchMedia = ((q: string) => ({ matches: q.includes("hover") })) as never
  window.scrollTo = jest.fn()
})

const links = () => Array.from(document.querySelectorAll<HTMLAnchorElement>("a"))
const WA_PREFIX = "https://wa.me/919309005400?text="

describe("landing page content (edge)", () => {
  it("every in-page anchor points at an element that exists (no dead #consultants buttons)", () => {
    render(<LandingPage />)
    const dead = links().map((a) => a.getAttribute("href")!).filter((h) => h.startsWith("#") && h.length > 1 && !document.querySelector(h))
    expect(dead).toEqual([])
  })

  // BUG: components/landing/home/hero.tsx:29 the WhatsApp URL ends with four spaces inside the attribute.
  it.failing("no link has leading or trailing whitespace in its href", () => {
    render(<LandingPage />)
    const messy = links().map((a) => a.getAttribute("href")!).filter((h) => h !== h.trim())
    expect(messy).toEqual([])
  })

  it("every WhatsApp link opens the same number with one of the two encoded greetings", () => {
    render(<LandingPage />)
    const wa = links().filter((a) => a.getAttribute("href")!.includes("wa.me"))
    expect(wa.length).toBeGreaterThanOrEqual(5)
    // General help, or the "Get my solution" buttons (online ordering is paused, so they start a chat instead).
    const greetings = [`${WA_PREFIX}Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu`, SOLUTION_HREF]
    for (const a of wa) expect(greetings).toContain(a.getAttribute("href")!.trim())
    expect(SOLUTION_HREF.startsWith(WA_PREFIX)).toBe(true)
  })

  it("links that open a new tab never give the new page access to this one", () => {
    render(<LandingPage />)
    for (const a of links().filter((x) => x.target === "_blank")) {
      // modern browsers imply noopener, but the markup should say so too
      expect(a.getAttribute("rel") ?? "").toMatch(/noopener/)
    }
  })

  it("the phone and email shown are the ones that are dialled and written to", () => {
    render(<LandingPage />)
    // Links that show a number must dial that number (the footer's "Call an expert" button shows no number).
    for (const a of links().filter((x) => x.getAttribute("href")!.startsWith("tel:") && /\d/.test(x.textContent ?? ""))) {
      expect(a.getAttribute("href")!.replace(/\D/g, "")).toBe(a.textContent!.replace(/\D/g, ""))
    }
    for (const a of links().filter((x) => x.getAttribute("href")!.startsWith("mailto:"))) {
      expect(a.getAttribute("href")).toBe(`mailto:${a.textContent}`)
    }
  })

  it("has exactly one h1 and no skipped heading levels", () => {
    render(<LandingPage />)
    const levels = Array.from(document.querySelectorAll("h1,h2,h3,h4")).map((h) => Number(h.tagName[1]))
    expect(levels.filter((l) => l === 1)).toHaveLength(1)
    levels.reduce((prev, cur) => {
      expect(cur - prev).toBeLessThanOrEqual(1)
      return cur
    })
  })

  it("every image has alt text (empty only when decorative) and every id is unique", () => {
    render(<LandingPage />)
    for (const img of document.querySelectorAll("img")) expect(img).toHaveAttribute("alt")
    const ids = Array.from(document.querySelectorAll("[id]")).map((e) => e.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })

  it("navigation landmarks are distinguishable and there is one main region", () => {
    render(<LandingPage />)
    const labels = Array.from(document.querySelectorAll("nav")).map((n) => n.getAttribute("aria-label"))
    expect(labels.every(Boolean)).toBe(true)
    expect(new Set(labels).size).toBe(labels.length)
    expect(screen.getAllByRole("main")).toHaveLength(1)
  })

  it("every 'get my solution' call to action opens the WhatsApp chat (online ordering is paused)", () => {
    render(<LandingPage />)
    const cta = links().filter((a) => /get my (vastu |home )?(report|solution)|start my vastu (report|solution)/i.test(a.textContent ?? ""))
    expect(cta.length).toBeGreaterThanOrEqual(5)
    for (const a of cta) expect(a.getAttribute("href")).toMatch(/^https:\/\/wa\.me\//)
  })

  it("lists the fourteen FAQ entries and each one opens and closes", async () => {
    render(<LandingPage />)
    const faqs = Array.from(document.querySelectorAll<HTMLDetailsElement>(".faq details"))
    expect(faqs).toHaveLength(14)
    for (const d of faqs) expect(d.querySelector("summary")!.textContent!.trim()).not.toBe("")
    const first = faqs[0]!
    expect(first.open).toBe(false)
    await userEvent.click(first.querySelector("summary")!)
    expect(first.open).toBe(true)
    await userEvent.click(first.querySelector("summary")!)
    expect(first.open).toBe(false)
  })

  it("every price on the page is one of the two published ones, and the tax treatment is stated", () => {
    const { container } = render(<LandingPage />)
    const prices = new Set(container.textContent!.match(/₹\d{1,3}(?:,\d{3})*/g))
    expect([...prices].sort()).toEqual(["₹2,999", "₹499"])
    expect(screen.getByText("one time, including GST")).toBeInTheDocument()
  })

  it("the skip link is the first focusable element", async () => {
    render(<LandingPage />)
    await userEvent.tab()
    expect(screen.getByText("Skip to content")).toHaveFocus()
  })

  it("the menu on small screens is a details element with the same sections as the desktop nav", () => {
    render(<LandingPage />)
    const desktop = Array.from(document.querySelectorAll(".nav__links a")).map((a) => a.getAttribute("href"))
    const mobile = Array.from(document.querySelectorAll(".menu__panel ul a")).map((a) => a.getAttribute("href"))
    expect(mobile).toEqual(desktop)
  })

  it("every global listener the page effects add is released on unmount", () => {
    const add = jest.spyOn(window, "addEventListener")
    render(<LandingPage />).unmount()
    const signals = add.mock.calls.filter(([t]) => t === "scroll" || t === "resize").map(([, , o]) => (o as AddEventListenerOptions).signal)
    expect(signals.length).toBeGreaterThanOrEqual(2)
    for (const sig of signals) expect(sig?.aborted).toBe(true)
    add.mockRestore()
  })
})

describe("contact form (edge)", () => {
  const name = () => screen.getByLabelText(/Full name/) as HTMLInputElement
  const phone = () => screen.getByLabelText(/Mobile number/) as HTMLInputElement
  const email = () => screen.getByLabelText(/Email address/) as HTMLInputElement
  const topic = () => screen.getByLabelText(/I need help with/) as HTMLSelectElement
  const message = () => screen.getByLabelText(/Your message/) as HTMLTextAreaElement
  const submit = () => screen.getByRole("button", { name: /Send message|Sending/ })
  const fill = async () => {
    await userEvent.type(name(), "Asha Rao")
    // A realistic visitor: 9876543210 (a straight sequence) and example.com (a reserved domain) are rejected as fake.
    await userEvent.type(phone(), "9812345670")
    await userEvent.type(email(), "asha.rao@gmail.com")
    await userEvent.selectOptions(topic(), "Something else")
    await userEvent.type(message(), "Please call me about my flat.")
  }

  it.each([
    ["+91 98765 43210", "9876543210"],
    ["098765 43210", "9876543210"],
    ["98765-43210", "9876543210"],
    ["9876543210123", "9876543210"],
  ])("pasting the number %p leaves %p in the box", (pasted, expected) => {
    render(<ContactForm />)
    fireEvent.change(phone(), { target: { value: pasted } })
    expect(phone().value).toBe(expected)
  })

  it.each([
    ["Asha123 Rao", "Asha Rao"],
    ["  Asha   Rao", "Asha Rao"],
    ["Ravi 😀", "Ravi "],
    ["आशा राव", "आशा राव"],
    ["O'Neil-Smith Jr.", "O'Neil-Smith Jr."],
  ])("typing the name %p leaves %p", (typed, shown) => {
    render(<ContactForm />)
    fireEvent.change(name(), { target: { value: typed } })
    expect(name().value).toBe(shown)
  })

  // Names in any script (Gujarati, Tamil, Bengali, Telugu...) and Latin diacritics (José, Śrī) are kept: the rules use \p{L}\p{M}.
  it.each([["Gujarati", "આશા પટેલ"], ["Tamil", "கார்த்திக்"], ["Latin with diacritics", "José Müller"]])("a %s name is kept as typed", (_n, typed) => {
    render(<ContactForm />)
    fireEvent.change(name(), { target: { value: typed } })
    expect(name().value).toBe(typed)
  })

  it("spaces are removed from an email as they are typed", () => {
    render(<ContactForm />)
    fireEvent.change(email(), { target: { value: " a b@c.com " } })
    expect(email().value).toBe("ab@c.com")
  })

  it("the message box is capped at 1000 characters and shows a live counter", async () => {
    render(<ContactForm />)
    expect(message()).toHaveAttribute("maxLength", "1000")
    expect(screen.getByText("0 / 1000")).toBeInTheDocument()
    await userEvent.type(message(), "Hello")
    expect(screen.getByText("5 / 1000")).toBeInTheDocument()
  })

  it("every error slot is a live alert region referenced by its field", async () => {
    render(<ContactForm />)
    await userEvent.click(submit())
    for (const f of [name(), phone(), email(), topic()]) {
      expect(f).toHaveAttribute("aria-invalid", "true")
      const ids = f.getAttribute("aria-describedby")!.split(" ")
      for (const id of ids) expect(document.getElementById(id)).not.toBeNull()
    }
    expect(screen.getAllByRole("alert").filter((a) => a.textContent)).toHaveLength(5)
  })

  it.each([
    ["a message of only spaces", () => fireEvent.change(message(), { target: { value: "          " } }), /Blank spaces are not accepted|Please write your message/],
    ["a message under ten characters", () => fireEvent.change(message(), { target: { value: "too short" } }), "Please write at least 10 characters."],
  ])("%s is explained on submit", async (_n, set, text) => {
    render(<ContactForm />)
    await fill()
    set()
    await userEvent.click(submit())
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(sendEnquiry).not.toHaveBeenCalled()
  })

  it.each([
    ["1234567890", "Indian mobile numbers start with 6, 7, 8 or 9."],
    ["9999999999", "Please enter your real mobile number."],
    ["98765", "Enter all 10 digits of your mobile number."],
  ])("the number %s is refused with %p", async (value, text) => {
    render(<ContactForm />)
    await fill()
    fireEvent.change(phone(), { target: { value } })
    await userEvent.click(submit())
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(phone()).toHaveFocus()
  })

  it.each(["a@b", "a..b@c.com", ".a@c.com", "a@c..com", "a@-c.com"])("the email %p is refused", async (value) => {
    render(<ContactForm />)
    await fill()
    fireEvent.change(email(), { target: { value } })
    await userEvent.click(submit())
    expect(email()).toHaveAttribute("aria-invalid", "true")
    expect(sendEnquiry).not.toHaveBeenCalled()
  })

  it("choosing the placeholder topic again flags it immediately (no need to submit)", async () => {
    render(<ContactForm />)
    await userEvent.selectOptions(topic(), "Home Vastu solution")
    expect(topic()).not.toHaveAttribute("aria-invalid")
    await userEvent.selectOptions(topic(), "")
    expect(await screen.findByText("Please choose one option.")).toBeInTheDocument()
  })

  it("a double click sends one enquiry, says Sending... and marks the button busy", async () => {
    let finish!: (v: unknown) => void
    jest.mocked(sendEnquiry).mockReturnValue(new Promise((r) => (finish = r)) as never)
    render(<ContactForm />)
    await fill()
    await userEvent.dblClick(submit())
    expect(submit()).toBeDisabled()
    expect(submit()).toHaveAttribute("aria-busy", "true")
    expect(submit()).toHaveTextContent("Sending...")
    expect(sendEnquiry).toHaveBeenCalledTimes(1)
    await act(async () => finish({ ok: true }))
  })

  it("the thank-you box takes focus so keyboard and screen-reader users notice it", async () => {
    jest.mocked(sendEnquiry).mockResolvedValue({ ok: true })
    render(<ContactForm />)
    await fill()
    await userEvent.click(submit())
    const box = await screen.findByText("Thank you, we got your message")
    await waitFor(() => expect(box.closest("div")).toHaveFocus())
  })

  it("after a server refusal the status is announced politely, and a good retry replaces it with the thank-you", async () => {
    jest.mocked(sendEnquiry).mockResolvedValueOnce({ ok: false, error: "Please wait a minute." }).mockResolvedValueOnce({ ok: true })
    render(<ContactForm />)
    await fill()
    await userEvent.click(submit())
    const status = await screen.findByRole("status")
    expect(status).toHaveAttribute("aria-live", "polite")
    expect(status).toHaveTextContent("Please wait a minute.")
    expect(submit()).toBeEnabled()
    await userEvent.click(submit())
    expect(await screen.findByText("Thank you, we got your message")).toBeInTheDocument()
  })

  it("a value filled into the hidden spam-trap field is forwarded so the server can reject it", async () => {
    jest.mocked(sendEnquiry).mockResolvedValue({ ok: false, error: "Something went wrong." })
    const { container } = render(<ContactForm />)
    await fill()
    fireEvent.change(container.querySelector('input[name="website"]')!, { target: { value: "http://spam.example" } })
    await userEvent.click(submit())
    expect(sendEnquiry).toHaveBeenCalledWith(expect.objectContaining({ website: "http://spam.example" }))
  })

  it("the spam-trap is hidden from assistive tech and the tab order", () => {
    const { container } = render(<ContactForm />)
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]')!
    expect(trap.closest(".hp")).toHaveAttribute("aria-hidden", "true")
    expect(trap).toHaveAttribute("tabindex", "-1")
  })

  it("sends the cleaned values, not what was typed (trimmed name, digits-only phone)", async () => {
    jest.mocked(sendEnquiry).mockResolvedValue({ ok: true })
    render(<ContactForm />)
    fireEvent.change(name(), { target: { value: "  Asha   Rao" } })
    fireEvent.change(phone(), { target: { value: "+91 98123 45670" } })
    fireEvent.change(email(), { target: { value: "asha.rao@gmail.com" } })
    await userEvent.selectOptions(topic(), "Talk to a Vastu consultant")
    fireEvent.change(message(), { target: { value: "  Please call me soon." } })
    await userEvent.click(submit())
    expect(sendEnquiry).toHaveBeenCalledWith({ name: "Asha Rao", phone: "9812345670", email: "asha.rao@gmail.com", topic: "Talk to a Vastu consultant", message: "Please call me soon.", website: "" })
  })
})
