import { render, screen, within } from "@testing-library/react"
import { LandingPage } from "../landing-page"

jest.mock("../../../app/actions/contact", () => ({ sendEnquiry: jest.fn() }))
jest.mock("next/font/google", () => ({ Poppins: () => ({ variable: "poppins" }) }))

const ORDER_START = "/order/property-type"

beforeEach(() => {
  class IO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.assign(window, { IntersectionObserver: IO })
  window.matchMedia = (() => ({ matches: false })) as never
  window.scrollTo = jest.fn()
})

describe("landing page 'Get my report' buttons", () => {
  // Each label with how many times it appears on the page.
  const BUTTONS: [RegExp, number][] = [
    [/^Get my report$/i, 1], // header (desktop)
    [/^Get my Vastu report$/i, 4], // mobile menu, hero, pricing, contact
    [/^Get my home report$/i, 1], // pricing
    [/^Start my Vastu report$/i, 1], // sample report section
  ]

  it.each(BUTTONS)("every %s link opens the order flow", (name, count) => {
    render(<LandingPage />)
    const links = screen.getAllByRole("link", { name })
    expect(links).toHaveLength(count)
    links.forEach((link) => expect(link).toHaveAttribute("href", ORDER_START))
  })

  it("sends every report call to action to the same first order step", () => {
    render(<LandingPage />)
    const reportLinks = screen
      .getAllByRole("link")
      .filter((a) => /\b(get|start) (my )?(vastu |home )?report\b/i.test(a.textContent ?? ""))
    expect(reportLinks.length).toBe(BUTTONS.reduce((n, [, c]) => n + c, 0))
    reportLinks.forEach((link) => expect(link).toHaveAttribute("href", ORDER_START))
  })

  it("keeps the header button visible in the site header", () => {
    render(<LandingPage />)
    const header = document.querySelector(".site-header") as HTMLElement
    expect(within(header).getByRole("link", { name: /^Get my report$/i })).toHaveAttribute("href", ORDER_START)
  })
})
