"use client"

import Link from "next/link"
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import { COL, DIRN, ELEMENTS, LOGIN_HREF, ZONES } from "./data"

const css = (c: string, extra?: CSSProperties) => ({ "--c": c, ...extra }) as CSSProperties
const RM = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion:reduce)").matches

const Check = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
)
const Cross = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
)

function FloorPlan({ cur, onPick }: { cur: number; onPick: (i: number) => void }) {
  const rooms = useRef<(SVGGElement | null)[]>([])
  const rot = useRef(0)
  const z = ZONES[cur]!

  // keep the wedge on the shortest rotation path to the new zone
  let angle = rot.current
  if (z.angle >= 0) {
    const d = (((z.angle - rot.current) % 360) + 540) % 360 - 180
    angle = rot.current + d
    rot.current = angle
  }

  const onKey = (e: KeyboardEvent, i: number) => {
    const k = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 } as Record<string, number>)[e.key]
    if (k) {
      e.preventDefault()
      const n = i + k
      if (n >= 0 && n < 9 && !(Math.abs(k) === 1 && Math.floor(n / 3) !== Math.floor(i / 3))) {
        rooms.current[n]?.focus()
        onPick(n)
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      onPick(i)
    }
  }

  return (
    <svg id="fp" viewBox="0 0 640 640" role="group" aria-label="Interactive floor plan, nine zones">
      <defs><clipPath id="cp"><rect x="50" y="50" width="540" height="540" /></clipPath></defs>
      {ZONES.map((zn, i) => {
        const x = 50 + (i % 3) * 180
        const y = 50 + Math.floor(i / 3) * 180
        const words = zn.room.split(" ")
        return (
          <g
            key={zn.dir}
            ref={(el) => { rooms.current[i] = el }}
            className={`room${i === cur ? " on" : ""}${i === 2 && cur === 2 ? " pulse" : ""}`}
            tabIndex={0}
            role="button"
            aria-label={`${zn.room}, ${DIRN[zn.dir]} zone, ${zn.element} element`}
            style={css(COL[zn.element])}
            onPointerEnter={(e) => e.pointerType === "mouse" && onPick(i)}
            onClick={() => onPick(i)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <rect className="cell" x={x} y={y} width="180" height="180" />
            <circle className="dot" cx={x + 20} cy={y + 20} r="5" />
            {words.length > 2 ? (
              <>
                <text className="rn" x={x + 90} y={y + 84}>{words.slice(0, 2).join(" ")}</text>
                <text className="rn" x={x + 90} y={y + 104}>{words.slice(2).join(" ")}</text>
              </>
            ) : (
              <text className="rn" x={x + 90} y={y + 96}>{zn.room}</text>
            )}
            <text className="dn" x={x + 90} y={y + 128}>{zn.dir}</text>
          </g>
        )
      })}
      <g clipPath="url(#cp)">
        <g id="wedge" style={{ opacity: z.angle < 0 ? 0 : 1, transform: `rotate(${angle}deg)` }}>
          <path d="M320 320L183-10H457Z" fill="#EA580C" opacity=".2" />
        </g>
      </g>
      <path d="M230 50V230M410 50V230M230 410V590M410 410V590M50 230H230M410 230H590M50 410H230M410 410H590" className="wall" opacity=".35" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" />
      <rect x="50" y="50" width="540" height="540" className="wall" />
      {([["N", 320, 34], ["E", 618, 326], ["S", 320, 624], ["W", 22, 326]] as const).map(([l, x, y]) => (
        <text key={l} className={`cd${l === "N" ? " n" : ""}`} x={x} y={y}>{l}</text>
      ))}
    </svg>
  )
}

function PlanSection({ cur, onPick }: { cur: number; onPick: (i: number) => void }) {
  const z = ZONES[cur]!
  const chips = useRef<HTMLDivElement>(null)

  const pick = (i: number) => {
    onPick(i)
    const c = chips.current
    const b = c?.children[i] as HTMLElement | undefined
    if (c && b && c.scrollWidth > c.clientWidth)
      c.scrollTo({ left: b.offsetLeft - c.clientWidth / 2 + b.offsetWidth / 2, behavior: RM() ? "auto" : "smooth" })
  }

  return (
    <section className="plan-s" id="plan">
      <div className="w">
        <div className="lh rv">
          <div>
            <span className="kick">Interactive explorer</span>
            <h2>Walk through a plan, <em>direction by direction</em></h2>
            <p className="lead">Select any room. The compass sweeps to its zone and the panel explains what Vastu suggests there.</p>
          </div>
        </div>
        <div className="ex">
          <div>
            <div className="pc rv">
              <div className="pch">
                <div className="lg" aria-label="Element colours">
                  {Object.entries(COL).map(([n, c]) => <span key={n} style={css(c)}>{n}</span>)}
                </div>
                <span className="hint">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="12" rx="2" /><path d="M7 11h.01M11 11h.01M15 11h.01M8 15h8" /></svg>
                  Arrow keys work too
                </span>
              </div>
              <FloorPlan cur={cur} onPick={pick} />
            </div>
            <div className="chips sx" ref={chips} role="group" aria-label="Rooms">
              {ZONES.map((zn, i) => (
                <button key={zn.dir} type="button" className="pill" aria-pressed={i === cur} onClick={() => pick(i)}>
                  <small>{zn.dir}</small>{zn.room}
                </button>
              ))}
            </div>
          </div>
          <aside className="info rv" style={css(COL[z.element])}>
            <div key={cur} aria-live="polite" className="pic">
              <span className="tag">{z.element} · {DIRN[z.dir]}</span>
              <h3>{z.room}</h3>
              <p>{z.blurb}</p>
              <div className="lists">
                <div><h4>Works well</h4><ul className="y">{z.good.map((t) => <li key={t}><Check />{t}</li>)}</ul></div>
                <div><h4>Better avoided</h4><ul className="n">{z.avoid.map((t) => <li key={t}><Cross />{t}</li>)}</ul></div>
              </div>
            </div>
            <div className="pnav">
              <button className="nb" type="button" aria-label="Previous room" onClick={() => pick((cur + 8) % 9)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
              </button>
              <span id="pct">{cur + 1} / 9</span>
              <button className="nb" type="button" aria-label="Next room" onClick={() => pick((cur + 1) % 9)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              </button>
              <Link className="lk" href={LOGIN_HREF}>Check my own plan →</Link>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}

const PT = ELEMENTS.map((_, i) => {
  const a = ((-90 + 72 * i) * Math.PI) / 180
  return [260 + 200 * Math.cos(a), 260 + 200 * Math.sin(a)] as const
})

function ElementsSection({ onShow }: { onShow: (zone: string) => void }) {
  const [cur, setCur] = useState(2)
  const e = ELEMENTS[cur]!
  const c = COL[e.name]

  return (
    <section className="el-s" id="elements">
      <svg className="rs" style={{ left: -140, top: 420, width: 420, height: 420 }} viewBox="0 0 100 100" aria-hidden="true"><use href="#rose" /></svg>
      <div className="w">
        <div className="lh rv">
          <div>
            <span className="kick">Pancha Bhuta</span>
            <h2>Five elements, five ways <em>a space behaves</em></h2>
            <p className="lead">Vastu reads a home through Earth, Water, Fire, Air and Space. Choose one to see where it lives in the plan.</p>
          </div>
          <span className="hint">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V5a2 2 0 0 1 4 0v6M13 10a2 2 0 0 1 4 0v2M17 11a2 2 0 0 1 4 0v4a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-3l-3-5a2 2 0 0 1 3-2l2 2" /></svg>
            Tap an element to explore
          </span>
        </div>
        <div className="els">
          <div className="orbit rv" role="group" aria-label="Five elements" style={{ "--ec": c } as CSSProperties}>
            <svg viewBox="0 0 520 520" aria-hidden="true">
              <circle cx="260" cy="260" r="248" className="ering" />
              <circle cx="260" cy="260" r="150" className="ering d" />
              <polygon points={PT.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")} className="epent" />
              {PT.map(([x, y], i) => <line key={i} x1="260" y1="260" x2={x} y2={y} className={`eline${i === cur ? " on" : ""}`} />)}
            </svg>
            <i className="glow g2" /><i className="glow g1" />
            <div className="orb" aria-hidden="true" style={{ borderRadius: e.radius }}>
              <i className="hl" />
              {ELEMENTS.map((el, i) => (
                <svg key={el.name} viewBox="0 0 24 24" className={i === cur ? "on" : undefined} dangerouslySetInnerHTML={{ __html: el.icon }} />
              ))}
            </div>
            {ELEMENTS.map((el, i) => (
              <button
                key={el.name}
                type="button"
                className="eb"
                style={{ left: `${PT[i]![0] / 5.2}%`, top: `${PT[i]![1] / 5.2}%`, "--c": COL[el.name] } as CSSProperties}
                aria-label={`${el.name}, ${el.direction}`}
                aria-pressed={i === cur}
                onClick={() => setCur(i)}
                onPointerEnter={(ev) => ev.pointerType === "mouse" && setCur(i)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: el.icon }} />
                <span>{el.name}</span>
              </button>
            ))}
          </div>
          <div className="ei" key={cur} aria-live="polite" style={css(c)}>
            <span className="tag">{e.sanskrit}</span>
            <h3>{e.name}</h3>
            <p>{e.blurb}</p>
            <div className="rows">
              <div className="row"><span>Direction</span><b>{e.direction}</b></div>
              <div className="row"><span>In the home</span><b>{e.where}</b></div>
            </div>
            <button className="btn ghost" type="button" onClick={() => onShow(e.zone)}>
              Show in floor plan
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" transform="rotate(180 12 12)" /></svg>
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

export function Explorer() {
  const [cur, setCur] = useState(2)
  const showZone = (zone: string) => {
    setCur(ZONES.findIndex((z) => z.dir === zone))
    document.getElementById("plan")?.scrollIntoView({ behavior: RM() ? "auto" : "smooth" })
  }

  return (
    <>
      <PlanSection cur={cur} onPick={setCur} />
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
        <defs>
          <symbol id="rose" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="48" fill="none" stroke="#EA580C" strokeOpacity=".3" strokeWidth=".6" />
            <circle cx="50" cy="50" r="36" fill="none" stroke="#EA580C" strokeOpacity=".3" strokeWidth=".6" strokeDasharray=".8 2.4" />
            <circle cx="50" cy="50" r="24" fill="none" stroke="#EA580C" strokeOpacity=".3" strokeWidth=".6" />
            <path d="M50 2 55.5 44.5 98 50 55.5 55.5 50 98 44.5 55.5 2 50 44.5 44.5Z" fill="#FDBA74" fillOpacity=".28" stroke="#EA580C" strokeOpacity=".32" strokeWidth=".5" />
            <path d="M50 22 53 47 78 50 53 53 50 78 47 53 22 50 47 47Z" fill="#FDBA74" fillOpacity=".38" />
          </symbol>
        </defs>
      </svg>
      <ElementsSection onShow={showZone} />
    </>
  )
}
