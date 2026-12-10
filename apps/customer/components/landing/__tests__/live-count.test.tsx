import { act, render } from "@testing-library/react"
import { LiveCount } from "../home/live-count"
import { propertiesSolved } from "../home/properties-solved"

const ist = (iso: string) => Date.parse(`${iso}+05:30`)

afterEach(() => jest.restoreAllMocks())

describe("properties solved count", () => {
  it("is 714 on 10 Dec 2026 and goes up by one each day", () => {
    expect(propertiesSolved(ist("2026-12-10T09:00:00"))).toBe(714)
    expect(propertiesSolved(ist("2026-12-11T09:00:00"))).toBe(715)
    expect(propertiesSolved(ist("2026-12-12T09:00:00"))).toBe(716)
    expect(propertiesSolved(ist("2027-12-10T09:00:00"))).toBe(714 + 365)
  })

  it("changes at midnight India time, not UTC", () => {
    expect(propertiesSolved(ist("2026-12-10T23:59:59"))).toBe(714)
    expect(propertiesSolved(ist("2026-12-11T00:00:00"))).toBe(715)
    expect(propertiesSolved(ist("2026-12-10T00:00:00"))).toBe(714)
  })

  it("never shows less than 714 (a wrong clock before the start date)", () => {
    expect(propertiesSolved(ist("2025-01-01T09:00:00"))).toBe(714)
  })

  it("counts up to today's number in the browser and ends exactly on it", () => {
    let now = 0
    let frames: FrameRequestCallback[] = []
    jest.spyOn(Date, "now").mockReturnValue(ist("2026-12-13T10:00:00"))
    jest.spyOn(performance, "now").mockImplementation(() => now)
    jest.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => (frames.push(cb), frames.length))
    window.matchMedia = (() => ({ matches: false })) as never
    const { container } = render(<LiveCount initial={714} />)
    const el = container.querySelector(".live-count")!
    const step = (t: number) => act(() => { now = t; const run = frames; frames = []; run.forEach((f) => f(t)) })
    step(0)
    expect(Number(el.getAttribute("data-count"))).toBeLessThan(717)
    step(700)
    step(1400)
    expect(el.textContent).toBe("717")
    expect(el).toHaveClass("live-count--done")
  })

  it("shows today's number straight away when the visitor prefers reduced motion", () => {
    jest.spyOn(Date, "now").mockReturnValue(ist("2026-12-20T10:00:00"))
    window.matchMedia = (() => ({ matches: true })) as never
    let frames: FrameRequestCallback[] = []
    jest.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => (frames.push(cb), frames.length))
    const { container } = render(<LiveCount initial={714} />)
    act(() => frames.forEach((f) => f(performance.now())))
    frames = []
    expect(container.querySelector(".live-count")!.textContent).toBe("724")
  })
})
