import { render, screen, within } from "@testing-library/react"
import { LandingPage } from "../landing-page"

jest.mock("../../../app/actions/contact", () => ({ sendEnquiry: jest.fn() }))
jest.mock("next/font/google", () => ({ Poppins: () => ({ variable: "poppins" }), Fraunces: () => ({ variable: "fraunces" }) }))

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

describe("landing page 'Get my solution' buttons", () => {
  // Each label with how many times it appears on the page.
  const BUTTONS: [RegExp, number][] = [
    [/^Get my solution$/i, 1], // header (desktop)
    [/^Get my Vastu solution$/i, 4], // mobile menu, hero, pricing, contact
    [/^Get my home solution$/i, 1], // pricing
    [/^Start my Vastu solution$/i, 1], // how it works
  ]

  it.each(BUTTONS)("every %s link opens the order flow", (name, count) => {
    render(<LandingPage />)
    const links = screen.getAllByRole("link", { name })
    expect(links).toHaveLength(count)
    links.forEach((link) => expect(link).toHaveAttribute("href", ORDER_START))
  })

  it("sends every solution call to action to the same first order step", () => {
    render(<LandingPage />)
    const ctaLinks = screen
      .getAllByRole("link")
      .filter((a) => /\b(get|start) (my )?(vastu |home )?solution\b/i.test(a.textContent ?? ""))
    expect(ctaLinks.length).toBe(BUTTONS.reduce((n, [, c]) => n + c, 0))
    ctaLinks.forEach((link) => expect(link).toHaveAttribute("href", ORDER_START))
  })

  it("keeps the header button visible in the site header", () => {
    render(<LandingPage />)
    const header = document.querySelector(".site-header") as HTMLElement
    expect(within(header).getByRole("link", { name: /^Get my solution$/i })).toHaveAttribute("href", ORDER_START)
  })
})
