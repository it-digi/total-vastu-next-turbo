"use client"

import { useEffect, useRef } from "react"
import { COL, ZONES } from "./data"

const GRID = ["M106 20V278", "M192 20V278", "M20 106H278", "M20 192H278"]
const GS = "#D9CBBB"
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

const Cells = ({ cells }: { cells: React.RefObject<(SVGRectElement | null)[]> }) => (
  <>
    {ZONES.map((z, i) => (
      <rect
        key={z.dir}
        ref={(el) => { cells.current[i] = el }}
        x={20 + (i % 3) * 86}
        y={20 + Math.floor(i / 3) * 86}
        width="86"
        height="86"
        fill={COL[z.element]}
        opacity="0"
      />
    ))}
  </>
)

export function HowItWorks() {
  const sec = useRef<HTMLElement>(null)
  const g1 = useRef<(SVGPathElement | null)[]>([])
  const b1 = useRef<SVGRectElement>(null)
  const c2 = useRef<(SVGRectElement | null)[]>([])
  const sw = useRef<SVGGElement>(null)
  const g2 = useRef<(SVGPathElement | null)[]>([])
  const b2 = useRef<SVGRectElement>(null)
  const c3 = useRef<(SVGRectElement | null)[]>([])
  const g3 = useRef<(SVGPathElement | null)[]>([])
  const b3 = useRef<SVGRectElement>(null)
  const prog = useRef<HTMLElement>(null)

  useEffect(() => {
    const root = sec.current
    if (!root) return
    const RM = matchMedia("(prefers-reduced-motion:reduce)").matches
    const steps = [...root.querySelectorAll(".st")]
    const arrs = [...root.querySelectorAll(".arr")]
    const gcs = [...root.querySelectorAll<HTMLElement>(".gc")]
    let tick = 0

    const run = () => {
      const h = parseInt(getComputedStyle(root.closest(".tv")!).getPropertyValue("--hh")) || 72
      const r = root.getBoundingClientRect()
      const p = RM ? 1 : cl((h - r.top) / (r.height - innerHeight + h))
      const a = cl(p / 0.3), b = cl((p - 0.3) / 0.35), c = cl((p - 0.65) / 0.3)

      g1.current.forEach((l, i) => l?.style.setProperty("stroke-dashoffset", String(1 - cl(a * 1.7 - i * 0.15))))
      b1.current?.setAttribute("opacity", String(cl(a * 1.5 - 0.2)))
      c2.current.forEach((z, i) => z?.setAttribute("opacity", String(cl(b * 2 - i * 0.12) * 0.2)))
      if (sw.current) {
        sw.current.setAttribute("opacity", b > 0 ? "1" : "0")
        sw.current.style.transform = `rotate(${b * 495}deg)`
      }
      const o2 = String(0.2 + 0.8 * cl(b * 3))
      g2.current.forEach((l) => l?.setAttribute("opacity", o2))
      b2.current?.setAttribute("opacity", o2)
      c3.current.forEach((z, i) => z?.setAttribute("opacity", String(cl(c * 2 - i * 0.1) * 0.2)))
      const o3 = String(0.2 + 0.8 * cl(c * 3))
      g3.current.forEach((l) => l?.setAttribute("opacity", o3))
      b3.current?.setAttribute("opacity", o3)
      gcs.forEach((g, i) => {
        const v = cl(c * 3 - i)
        g.style.opacity = String(v)
        g.style.transform = `translateY(${(1 - v) * 12}px)`
      })
      const s = p < 0.3 ? 0 : p < 0.65 ? 1 : 2
      steps.forEach((e, i) => e.classList.toggle("on", RM || i === s))
      arrs.forEach((e, i) => e.classList.toggle("on", RM || s > i))
      if (prog.current) prog.current.style.transform = `scaleX(${p})`
    }
    const onScroll = () => {
      if (tick) return
      tick = requestAnimationFrame(() => { tick = 0; run() })
    }
    run()
    addEventListener("scroll", onScroll, { passive: true })
    addEventListener("resize", onScroll)
    return () => {
      cancelAnimationFrame(tick)
      removeEventListener("scroll", onScroll)
      removeEventListener("resize", onScroll)
    }
  }, [])

  const Box = ({ r }: { r: React.RefObject<SVGRectElement | null> }) => (
    <rect ref={r} x="20" y="20" width="258" height="258" fill="none" stroke="#1C1917" strokeWidth="5" />
  )
  const Lines = ({ refs, draw }: { refs: React.RefObject<(SVGPathElement | null)[]>; draw?: boolean }) => (
    <>
      {GRID.map((d, i) => (
        <path
          key={d}
          ref={(el) => { refs.current[i] = el }}
          d={d}
          fill="none"
          stroke={GS}
          strokeWidth="2"
          {...(draw ? { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 } : {})}
        />
      ))}
    </>
  )

  return (
    <section className="story" id="process" ref={sec}>
      <div className="pin">
        <svg className="rs" style={{ right: -80, top: -40, width: 460, height: 460 }} viewBox="0 0 100 100" aria-hidden="true"><use href="#rose" /></svg>
        <div className="w">
          <div className="lh">
            <div>
              <span className="kick">How it works</span>
              <h2>From plan to guidance in <em>three steps</em></h2>
              <p className="lead">No site visit needed to start. Most reports reach you within 24 to 48 hours.</p>
            </div>
            <span className="hint">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="5" /><path d="M12 7v4" /></svg>
              Scroll to follow each step
            </span>
          </div>
          <div className="steps">
            <article className="st on">
              <div className="ill">
                <svg viewBox="0 0 298 298" aria-hidden="true">
                  <Lines refs={g1} draw />
                  <rect ref={b1} x="20" y="20" width="258" height="258" fill="none" stroke="#1C1917" strokeWidth="5" strokeDasharray="54 32" strokeDashoffset="27" opacity="0" />
                </svg>
              </div>
              <div className="stt"><b>1</b><h3>Share your floor plan</h3></div>
              <p>Upload a plan or a clear photo of one. We read the layout and where each room sits.</p>
            </article>
            <article className="st">
              <div className="ill">
                <svg viewBox="0 0 298 298" aria-hidden="true">
                  <Cells cells={c2} />
                  <g ref={sw} opacity="0" style={{ transformOrigin: "149px 149px" }}><path d="M149 149L66-51H232Z" fill="#EA580C" opacity=".3" /></g>
                  <Lines refs={g2} />
                  <Box r={b2} />
                </svg>
              </div>
              <div className="stt"><b>2</b><h3>Understand the directions</h3></div>
              <p>We align the plan to true north and map every room to its zone and element.</p>
            </article>
            <article className="st">
              <div className="ill">
                <svg viewBox="0 0 298 298" aria-hidden="true">
                  <Cells cells={c3} />
                  <Lines refs={g3} />
                  <Box r={b3} />
                </svg>
                <span className="gc c1">Keep the north-east light</span>
                <span className="gc c2">Heavy storage south-west</span>
                <span className="gc c3">Kitchen suits the south-east</span>
              </div>
              <div className="stt"><b>3</b><h3>Receive clear guidance</h3></div>
              <p>Your report lists practical, non-structural suggestions, room by room.</p>
            </article>
            {["a1", "a2"].map((c) => (
              <span key={c} className={`arr ${c}`} aria-hidden="true">
                <svg viewBox="0 0 16 16" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
              </span>
            ))}
          </div>
          <div className="prog" aria-hidden="true"><i ref={prog as React.RefObject<HTMLElement>} /></div>
        </div>
      </div>
    </section>
  )
}
