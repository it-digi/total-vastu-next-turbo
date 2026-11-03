"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { REMEDIES, type Remedy } from "./data"

function Scene({ items, className, id }: { items: Remedy["before"]; className: string; id: string }) {
  return (
    <div className={className} id={id}>
      <span className="n">N ↑</span>
      {items.map(([n, x, y, w, h, c]) => (
        <div
          key={n}
          className={`it${w < 30 ? " sm" : ""}`}
          style={{ "--c": c, left: `${x / 3.2}%`, top: `${y / 2.2}%`, width: `${w / 3.2}%`, height: `${h / 2.2}%` } as CSSProperties}
        >
          <span>{w < 30 ? "" : n}</span>
        </div>
      ))}
    </div>
  )
}

export function Remedies() {
  const [cur, setCur] = useState(0)
  const [pos, setPos] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  const s = REMEDIES[cur]!

  // intro sweep when scrolled into view
  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(
      (es, o) => {
        if (!es[0]?.isIntersecting) return
        o.disconnect()
        if (matchMedia("(prefers-reduced-motion:reduce)").matches) return
        const t0 = performance.now()
        const f = (t: number) => {
          const k = Math.min(1, (t - t0) / 1400)
          setPos(92 - 42 * (1 - Math.pow(1 - k, 3)))
          if (k < 1) requestAnimationFrame(f)
        }
        setPos(92)
        requestAnimationFrame(f)
      },
      { threshold: 0.5 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <section className="rem-s" id="remedies">
      <svg className="rs" style={{ left: -120, top: -101, width: 380, height: 380 }} viewBox="0 0 100 100" aria-hidden="true"><use href="#rose" /></svg>
      <div className="w">
        <div className="lh rv">
          <div>
            <span className="kick">Practical remedies</span>
            <h2>Small moves, <em>shown in the room</em></h2>
            <p className="lead">Drag the handle to compare a layout before and after a practical adjustment. No demolition required.</p>
          </div>
          <span className="hint">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18" /></svg>
            Drag or use arrow keys
          </span>
        </div>
        <div className="cr">
          <div className="cmp rv" ref={box} style={{ "--pos": `${pos}%` } as CSSProperties}>
            <Scene items={s.before} className="scn" id="bf" />
            <Scene items={s.after} className="scn af" id="af" />
            <span className="fr" />
            <span className="lb" style={{ left: 16 }}>Before</span>
            <span className="lb a" style={{ right: 16 }}>After</span>
            <div className="hdl" />
            <input
              type="range"
              min={0}
              max={100}
              value={pos}
              aria-label="Compare before and after"
              aria-valuetext={`${Math.round(100 - pos)}% after shown`}
              onChange={(e) => setPos(Number(e.target.value))}
            />
          </div>
          <div className="nts">
            <div className="chips" role="group" aria-label="Example rooms">
              {REMEDIES.map((r, i) => (
                <button key={r.label} type="button" className="pill" aria-pressed={i === cur} onClick={() => setCur(i)}>
                  {r.label}
                </button>
              ))}
            </div>
            <div className="nc"><b>Before</b><p aria-live="polite">{s.beforeNote}</p></div>
            <div className="nc af2"><b>After</b><p aria-live="polite">{s.afterNote}</p></div>
            <p className="fine">Illustrative layouts. Vastu offers practical suggestions for arranging a space; it doesn’t promise specific outcomes.</p>
          </div>
        </div>
      </div>
    </section>
  )
}
