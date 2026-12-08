import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { sendEnquiry } from "../../app/actions/contact"
import { CTASection } from "../cta-section"
import { Consultants } from "../landing/home/consultants"
import { ContactForm } from "../landing/home/contact-form"
import { CLEAN, RULES } from "../landing/home/contact-rules"
import { PageEffects } from "../landing/home/page-effects"
import { LandingPage } from "../landing/landing-page"

jest.mock("../../app/actions/contact", () => ({ sendEnquiry: jest.fn() }))
jest.mock("next/font/google", () => ({ Poppins: () => ({ variable: "poppins" }) }))

let reducedMotion = false
let observers: { cb: (entries: { isIntersecting: boolean; target: Element }[]) => void; els: Element[] }[] = []

afterEach(() => jest.useRealTimers())

beforeEach(() => {
  jest.mocked(sendEnquiry).mockReset()
  reducedMotion = false
  observers = []
  class IO {
    els: Element[] = []
    constructor(public cb: (typeof observers)[number]["cb"]) {
      observers.push(this)
    }
    observe(el: Element) {
      this.els.push(el)
    }
    unobserve() {}
    disconnect() {}
  }
  Object.assign(window, { IntersectionObserver: IO })
  window.matchMedia = ((q: string) => ({ matches: q.includes("hover") || reducedMotion })) as never
  window.scrollTo = jest.fn()
})

describe("landing page", () => {
  it("links the calls to action to the app's routes and has no dead links", () => {
    render(<LandingPage />)
    expect(screen.getByRole("main")).toBeInTheDocument()
    expect(screen.getByText("Skip to content")).toHaveAttribute("href", "#main")
    for (const href of ["/order/property-type", "/consultants"])
      expect(document.querySelector(`a[href="${href}"]`)).not.toBeNull()
    expect(document.querySelector('a[href="/sign-in"]')).toBeNull()
    expect(document.querySelector('a[href^="javascript"], a:not([href])')).toBeNull()
    for (const a of document.querySelectorAll('a[href^="#"]'))
      expect(document.querySelector(a.getAttribute("href")!)).not.toBeNull()
  })

  it("runs the scroll, reveal and menu effects, and removes them on unmount", () => {
    jest.useFakeTimers()
    const { unmount } = render(<LandingPage />)
    act(() => {
      window.scrollY = 800
      window.dispatchEvent(new Event("scroll"))
      jest.advanceTimersByTime(20) // the faked animation frame
    })
    expect(document.querySelector(".site-header")).toHaveClass("is-stuck")
    fireEvent.click(document.querySelector(".to-top")!)
    expect(window.scrollTo).toHaveBeenCalled()

    const menu = document.querySelector<HTMLDetailsElement>(".menu")!
    menu.open = true
    fireEvent.click(document.body)
    expect(menu.open).toBe(false)

    act(() => observers.forEach((o) => o.cb(o.els.map((target) => ({ isIntersecting: true, target })))))
    act(() => jest.advanceTimersByTime(1000))
    expect(document.querySelector(".steps")).toHaveClass("is-drawn")

    unmount()
    expect(document.querySelector(".tv")).toBeNull()
  })

  // The consultants section is hidden on the page for now, so its tilt is checked on the section itself.
  it("tilts a consultant card once it has been revealed", () => {
    jest.useFakeTimers()
    render(
      <div className="tv">
        <Consultants />
        <PageEffects />
      </div>,
    )
    act(() => observers.forEach((o) => o.cb(o.els.map((target) => ({ isIntersecting: true, target })))))
    act(() => jest.advanceTimersByTime(1000))
    const card = document.querySelector<HTMLElement>(".consultant")!
    expect(card).toHaveClass("is-in", "is-done")
    fireEvent.pointerMove(card)
    expect(card.style.transform).toContain("perspective")
    fireEvent.pointerLeave(card)
    expect(card.style.transform).toBe("")
  })

  it("shows everything at once with reduced motion", () => {
    reducedMotion = true
    render(<LandingPage />)
    expect(document.querySelector(".reveal:not(.is-in)")).toBeNull()
  })
})

describe("contact form", () => {
  const fill = async () => {
    await userEvent.type(screen.getByLabelText(/Full name/), "Asha Rao")
    await userEvent.type(screen.getByLabelText(/Mobile number/), "9876543210")
    await userEvent.type(screen.getByLabelText(/Email address/), "asha@example.com")
    await userEvent.selectOptions(screen.getByLabelText(/I need help with/), "Something else")
    await userEvent.type(screen.getByLabelText(/Your message/), "Please call me about my flat.")
  }
  const send = () => userEvent.click(screen.getByRole("button", { name: "Send message" }))

  it("validates and cleans input", () => {
    expect(CLEAN.phone!("+91 98765-43210")).toBe("9876543210")
    expect(CLEAN.name!(" Asha1  Rao@")).toBe("Asha Rao")
    expect(RULES.phone("1234567890")).not.toBe("")
    expect(RULES.phone("9999999999")).not.toBe("")
    expect(RULES.email("a..b@example.com")).not.toBe("")
    expect(RULES.name("आशा")).toBe("")
    expect(RULES.message("          ")).not.toBe("")
  })

  it("blocks an empty form and focuses the first bad field", async () => {
    render(<ContactForm />)
    await send()
    expect(screen.getByLabelText(/Full name/)).toHaveFocus()
    expect(screen.getByText("Please choose one option.")).toBeInTheDocument()
    expect(sendEnquiry).not.toHaveBeenCalled()
  })

  it("sends a valid enquiry and shows the thank-you box", async () => {
    jest.mocked(sendEnquiry).mockResolvedValue({ ok: true })
    render(<ContactForm />)
    await fill()
    await send()
    expect(sendEnquiry).toHaveBeenCalledWith(expect.objectContaining({ name: "Asha Rao", phone: "9876543210", website: "" }))
    await userEvent.click(screen.getByRole("button", { name: "Send another message" }))
    expect(screen.getByLabelText(/Full name/)).toHaveValue("")
  })

  it.each([
    ["a rejected request", () => Promise.resolve({ ok: false as const, error: "Please wait a minute." }), /wait a minute/],
    ["a network failure", () => Promise.reject(new Error("offline")), /Could not reach/],
  ])("keeps the input after %s", async (_, response, message) => {
    jest.mocked(sendEnquiry).mockImplementation(response)
    render(<ContactForm />)
    await fill()
    await send()
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Asha Rao")
  })
})

describe("CTASection (legacy marketing block)", () => {
  it("renders the pitch", () => {
    render(<CTASection />)
    expect(screen.getByText("Ready to Transform Your Space?")).toBeInTheDocument()
  })
})
