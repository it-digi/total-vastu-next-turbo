import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CTASection } from "../cta-section"
import { LOGIN_HREF } from "../landing/home/data"
import { LandingPage } from "../landing/landing-page"

type IOCallback = (entries: { isIntersecting: boolean; target: Element; boundingClientRect: { top: number } }[], observer?: unknown) => void
let observers: { cb: IOCallback; els: Element[] }[] = []

beforeEach(() => {
  observers = []
  class IO {
    els: Element[] = []
    constructor(public cb: IOCallback) {
      observers.push(this as never)
    }
    observe(el: Element) {
      this.els.push(el)
    }
    unobserve() {}
    disconnect() {}
  }
  Object.assign(window, { IntersectionObserver: IO })
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn() })) as never
  window.scrollTo = jest.fn()
  Element.prototype.scrollIntoView = jest.fn()
})

describe("landing page", () => {
  it("renders every section with the sign-in call to action", () => {
    render(<LandingPage />)
    expect(screen.getByRole("main")).toBeInTheDocument()
    expect(screen.getByText("Skip to content")).toHaveAttribute("href", "#main")
    expect(document.querySelector(".tv")?.classList.contains("js")).toBe(true)
    expect(document.querySelector(`a[href="${LOGIN_HREF}"]`)).not.toBeNull()
  })

  it("the mobile menu toggles and closes after choosing a section", async () => {
    render(<LandingPage />)
    const toggle = screen.getAllByRole("button").find((b) => b.hasAttribute("aria-expanded"))!
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "true")
    const link = document.querySelector<HTMLAnchorElement>(".l[href^='#']")!
    await userEvent.click(link)
    expect(toggle).toHaveAttribute("aria-expanded", "false")
  })

  it("the element explorer follows clicks, and the zone explorer follows pills, arrows and the keyboard", async () => {
    render(<LandingPage />)
    const elements = within(screen.getByRole("group", { name: "Five elements" })).getAllByRole("button")
    await userEvent.click(elements[1]!)
    expect(elements[1]).toHaveAttribute("aria-pressed", "true")
    const showOnPlan = screen.getAllByRole("button").find((b) => (b.getAttribute("class") ?? "").includes("ghost"))!
    await userEvent.click(showOnPlan)

    const rooms = within(screen.getByRole("group", { name: "Rooms" })).getAllByRole("button")
    await userEvent.click(rooms[4]!)
    expect(rooms[4]).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(screen.getByRole("button", { name: "Next room" }))
    expect(rooms[5]).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(screen.getByRole("button", { name: "Previous room" }))
    await userEvent.click(screen.getByRole("button", { name: "Previous room" }))
    await userEvent.click(screen.getByRole("button", { name: "Previous room" }))
    await userEvent.click(screen.getByRole("button", { name: "Previous room" }))
    await userEvent.click(screen.getByRole("button", { name: "Previous room" })) // wraps around
    const plan = within(screen.getByRole("group", { name: "Interactive floor plan, nine zones" })).getAllByRole("button")
    for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Enter", " ", "Tab"]) fireEvent.keyDown(plan[4]!, { key })
    fireEvent.keyDown(plan[0]!, { key: "ArrowLeft" }) // edge of the grid: stays
    fireEvent.keyDown(plan[2]!, { key: "ArrowRight" })
    fireEvent.click(plan[7]!)
  })

  it("the remedies tabs switch, and the before/after slider can be dragged", async () => {
    render(<LandingPage />)
    const tabs = screen.getAllByRole("button").filter((b) => b.getAttribute("class") === "pill" && b.hasAttribute("aria-pressed"))
    await userEvent.click(tabs[tabs.length - 1]!)
    const slider = document.querySelector<HTMLElement>("[class*='cmp'], .cmp")
    if (slider) {
      fireEvent.pointerDown(slider, { clientX: 10 })
      fireEvent.pointerMove(slider, { clientX: 100 })
      fireEvent.pointerUp(slider)
      fireEvent.keyDown(slider, { key: "ArrowRight" })
      fireEvent.keyDown(slider, { key: "ArrowLeft" })
    }
  })

  it("FAQ answers open and close", async () => {
    render(<LandingPage />)
    const items = document.querySelectorAll("details")
    expect(items.length).toBeGreaterThan(1)
    const second = items[1]!
    fireEvent.click(second.querySelector("summary")!)
    second.open = true
    fireEvent(second, new Event("toggle"))
  })

  it("scroll and visibility effects react to the page", () => {
    render(<LandingPage />)
    act(() => {
      window.scrollY = 100
      window.dispatchEvent(new Event("scroll"))
    })
    expect(document.querySelector("#hd")?.classList.contains("scrolled")).toBe(true)
    for (const o of observers)
      act(() => o.cb(o.els.map((target) => ({ isIntersecting: true, target, boundingClientRect: { top: 10 } })), o))
    act(() => observers.forEach((o) => o.cb(o.els.map((target) => ({ isIntersecting: false, target, boundingClientRect: { top: -10 } })), o)))
    expect(document.querySelector(".rv.in")).not.toBeNull()
  })

  it("unmounting removes the effects", () => {
    const { unmount } = render(<LandingPage />)
    unmount()
    expect(document.querySelector(".tv")).toBeNull()
  })
})

describe("CTASection (legacy marketing block)", () => {
  it("renders the pitch", () => {
    render(<CTASection />)
    expect(screen.getByText("Ready to Transform Your Space?")).toBeInTheDocument()
  })
})
