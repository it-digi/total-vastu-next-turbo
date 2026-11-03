"use client"

import Link from "next/link"
import { useEffect, useRef } from "react"
import { LOGIN_HREF } from "./data"

export function Hero() {
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = stage.current
    if (!el || matchMedia("(prefers-reduced-motion:reduce)").matches) return
    const layers = [...el.querySelectorAll<SVGGElement>("[data-d]")]
    let mx = 0
    let my = 0
    const paint = () => {
      const s = Math.min(1, Math.max(0, scrollY / innerHeight))
      layers.forEach((l) => {
        const d = Number(l.dataset.d)
        l.style.transform = `translate3d(${mx * d * -26}px,${my * d * -16 + s * d * 46}px,0)`
      })
    }
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      mx = (e.clientX - r.left) / r.width - 0.5
      my = (e.clientY - r.top) / r.height - 0.5
      paint()
    }
    const leave = () => {
      mx = my = 0
      paint()
    }
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerleave", leave)
    addEventListener("scroll", paint, { passive: true })
    return () => {
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerleave", leave)
      removeEventListener("scroll", paint)
    }
  }, [])

  return (
    <section className="hero" id="top">
      <div className="w">
        <div>
          <span className="kick in-1">Vedic space architecture</span>
          <h1 className="in-1">
            Harmonious spaces, <span>brighter lives</span>
          </h1>
          <p className="lead in-2">
            Expert Vastu analysis for your home, workplace or industrial space. Share a floor plan and see how every
            room sits against the eight directions, with practical guidance you can act on.
          </p>
          <div className="cta in-3">
            <Link className="btn" href={LOGIN_HREF}>
              Get your Vastu report
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
            <a className="btn ghost" href="#plan">
              Explore a floor plan
            </a>
          </div>
          <ul className="trust in-4">
            <li><b>10,000+</b><span>Certified Vastu audits</span></li>
            <li><b>Certified</b><span>Expert consultants</span></li>
            <li><b>24–48 hrs</b><span>Report turnaround</span></li>
          </ul>
        </div>
        <div className="stage in-2" ref={stage}>
          <svg viewBox="0 0 600 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs>
              <linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFD7A8" /><stop offset=".7" stopColor="#FFF1DE" /></linearGradient>
              <radialGradient id="sn"><stop offset="0" stopColor="#FFB15E" stopOpacity=".95" /><stop offset="1" stopColor="#FFB15E" stopOpacity="0" /></radialGradient>
              <linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFE9C9" /><stop offset="1" stopColor="#FFC98C" stopOpacity=".5" /></linearGradient>
            </defs>
            <rect width="600" height="560" fill="url(#sk)" />
            <g data-d=".3"><circle cx="430" cy="170" r="190" fill="url(#sn)" /><circle cx="430" cy="170" r="36" fill="#FF9A45" /><path className="march" d="M60 330Q250 40 440 170" fill="none" stroke="#EA580C" strokeWidth="2" opacity=".6" /></g>
            <g data-d=".6" fill="#EA580C" opacity=".13"><path d="M0 380V300l60-30 50 30 40-20 60 30v90zM420 380V290l50-34 60 34 70-20v110z" /></g>
            <g data-d="1"><path d="M130 520V250a170 170 0 0 1 340 0v270z" fill="#FFFBF5" opacity=".55" stroke="#EA580C" strokeWidth="2.5" /><path d="M170 520V256a130 130 0 0 1 260 0v264z" fill="url(#gl)" stroke="#EA580C" strokeWidth="1.5" opacity=".9" /><path d="M300 126v394M170 330h260" stroke="#EA580C" strokeWidth="1" opacity=".35" /><path d="M110 520V300M490 520V300" stroke="#B45309" strokeWidth="10" strokeLinecap="round" opacity=".35" /></g>
            <g data-d="1.6"><g transform="translate(300 500) scale(1 .3)"><g className="rose"><circle r="170" fill="none" stroke="#EA580C" strokeWidth="3" /><circle r="128" fill="none" stroke="#EA580C" strokeWidth="1.5" strokeDasharray="3 7" /><path d="M0-170L24-24 170 0 24 24 0 170-24 24-170 0-24-24Z" fill="#EA580C" opacity=".85" /><path d="M0-110L16-16 110 0 16 16 0 110-16 16-110 0-16-16Z" fill="#FFB15E" /></g></g></g>
          </svg>
          <div className="chip" style={{ left: "5%", top: "7%" }} aria-hidden="true"><b>North-East</b><i>Calm, bright, open</i></div>
          <div className="chip" style={{ right: "5%", top: "42%", animationDelay: "-3s" }} aria-hidden="true"><b>South-East</b><i>Kitchen and fire</i></div>
          <div className="rep" aria-label="Sample report preview">
            <div className="rep-h">Sample report<b>9 zones mapped</b></div>
            <ul>
              <li><i style={{ "--c": "#0891B2" } as React.CSSProperties} />Puja room · NE<em className="ok">Well placed</em></li>
              <li><i style={{ "--c": "#EA580C" } as React.CSSProperties} />Kitchen · SE<em className="ok">Well placed</em></li>
              <li><i style={{ "--c": "#B45309" } as React.CSSProperties} />Storage · NE<em className="fx">Move to SW</em></li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

const SERVICES = [
  ["Home Vastu", "Apartments, villas and new builds, room by room.", "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
  ["Workplace Vastu", "Offices, shops and clinics, from entry to cabin.", "M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M3 21h18M8 8h3M8 12h3M8 16h3"],
  ["Industrial Vastu", "Factories and warehouses, including machinery zones.", "M3 21V11l6 4v-4l6 4V7l6-3v17zM3 21h18"],
] as const

export function Services() {
  return (
    <section className="svc" aria-label="Services">
      <div className="w">
        <div className="sv">
          {SERVICES.map(([title, text, path]) => (
            <Link key={title} className="sc rv" href={LOGIN_HREF}>
              <span className="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg></span>
              <span><h3>{title}</h3><p>{text}</p></span>
              <span className="ar" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
