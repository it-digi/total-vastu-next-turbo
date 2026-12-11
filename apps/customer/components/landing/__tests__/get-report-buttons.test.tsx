import { render, screen, within } from "@testing-library/react"
import { SOLUTION_HREF } from "../home/links"
import { LandingPage } from "../landing-page"

jest.mock("../../../app/actions/contact", () => ({ sendEnquiry: jest.fn() }))
jest.mock("next/font/google", () => ({ Poppins: () => ({ variable: "poppins" }), Fraunces: () => ({ variable: "fraunces" }) }))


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
    [/^Discuss Your Vastu Needs & Get Solutions on WhatsApp$/i, 1], // how it works
  ]

  // Online ordering is paused on the landing page: these buttons open a WhatsApp chat instead of the sign-in page.
  it.each(BUTTONS)("every %s link opens a WhatsApp chat in a new tab", (name, count) => {
    render(<LandingPage />)
    const links = screen.getAllByRole("link", { name })
    expect(links).toHaveLength(count)
    for (const link of links) {
      expect(link).toHaveAttribute("href", SOLUTION_HREF)
      expect(link).toHaveAttribute("target", "_blank")
      expect(link.getAttribute("rel")).toMatch(/noopener/)
    }
  })

  it("sends every solution call to action to the same first order step", () => {
    render(<LandingPage />)
    const ctaLinks = screen
      .getAllByRole("link")
      .filter((a) => /\b(get|start) (my )?(vastu |home )?solutions?\b/i.test(a.textContent ?? ""))
    expect(ctaLinks.length).toBe(BUTTONS.reduce((n, [, c]) => n + c, 0))
    ctaLinks.forEach((link) => expect(link).toHaveAttribute("href", SOLUTION_HREF))
  })

  it("has no link or button that leads to the sign-in page or the order flow (which needs sign-in)", () => {
    render(<LandingPage />)
    const hrefs = Array.from(document.querySelectorAll("a[href]")).map((a) => a.getAttribute("href")!)
    expect(hrefs.filter((h) => /^\/(sign-in|order|reports|account)(\/|\?|$)/.test(h))).toEqual([])
    expect(SOLUTION_HREF).toMatch(/^https:\/\/wa\.me\/\d+\?text=/)
  })

  it("keeps the header button visible in the site header", () => {
    render(<LandingPage />)
    const header = document.querySelector(".site-header") as HTMLElement
    expect(within(header).getByRole("link", { name: /^Get my solution$/i })).toHaveAttribute("href", SOLUTION_HREF)
  })
})
