"use client"

import Link from "next/link"
import { useState } from "react"
import { FAQS, LOGIN_HREF } from "./data"

export function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <section className="faq-s" id="faq">
      <div className="w">
        <div className="fq">
          <div className="lh rv">
            <div>
              <span className="kick">FAQs</span>
              <h2>Questions, <em>answered</em></h2>
              <p className="lead">Still unsure? Send your plan and a consultant will walk you through it.</p>
            </div>
          </div>
          <div className="acc rv">
            {FAQS.map(([q, a], i) => (
              <details
                key={q}
                open={open === i}
                onToggle={(e) => {
                  const isOpen = (e.currentTarget as HTMLDetailsElement).open
                  if (isOpen) setOpen(i)
                  else if (open === i) setOpen(-1)
                }}
              >
                <summary>{q}<i aria-hidden="true" /></summary>
                <p className="ans">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

const Tick = () => (
  <span>
    <svg viewBox="0 0 16 16" fill="none" stroke="#EA580C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5" /></svg>
  </span>
)

export function Cta() {
  return (
    <section className="cta-s" id="cta">
      <div className="w">
        <div className="band rv">
          <svg className="rs" style={{ right: -89, top: -111, width: 360, height: 360 }} viewBox="0 0 100 100" aria-hidden="true"><use href="#rose" /></svg>
          <svg className="rs" style={{ left: -91, top: -91, width: 360, height: 360 }} viewBox="0 0 100 100" aria-hidden="true"><use href="#rose" /></svg>
          <div>
            <span className="kick">Get started</span>
            <h2>See your own plan through <em>Vastu</em></h2>
            <p className="lead">Share your floor plan and we’ll map each room to its direction, with guidance you can act on.</p>
            <ul className="tp">
              <li><Tick />10,000+ certified Vastu audits</li>
              <li><Tick />Certified consultants</li>
              <li><Tick />Report in 24 to 48 hours</li>
            </ul>
          </div>
          <div className="fm">
            <h3>Get your Vastu report</h3>
            <p className="fine">Log in with your mobile number to share your floor plan and place your order. It takes under a minute.</p>
            <Link className="btn big" href={LOGIN_HREF}>
              Log in to get your report
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </Link>
            <p className="fine">Your details and plan are used only to prepare your report.</p>
          </div>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <>
      <footer className="ft">
        <div className="w">
          <div className="fc">
            <div className="fb">
              <img alt="Total Vastu" height={37} src="/landing/logo-home.png" />
              <p>Vedic space architecture and energy harmonization for homes, workplaces and industrial spaces.</p>
              <Link className="btn sm" href={LOGIN_HREF}>Get your report</Link>
            </div>
            <div className="fcol">
              <h4>Explore</h4>
              <a href="#plan">Floor-plan explorer</a><a href="#elements">Five elements</a><a href="#process">How it works</a><a href="#remedies">Remedies</a>
            </div>
            <div className="fcol">
              <h4>Services</h4>
              <Link href={LOGIN_HREF}>Home Vastu</Link><Link href={LOGIN_HREF}>Workplace Vastu</Link><Link href={LOGIN_HREF}>Industrial Vastu</Link><Link href="/consultants">Consultations</Link>
            </div>
            <div className="fcol">
              <h4>Support</h4>
              <Link href="/reports">My Reports</Link><a href="#">Learn</a><a href="#">Contact us</a><a href="#faq">FAQs</a>
            </div>
          </div>
          <div className="fbar">
            <p>© {new Date().getFullYear()} Total Vastu. Harmonious Spaces, Brighter Lives.</p>
            <div><a href="#">Privacy Policy</a><a href="#">Terms of Service</a><a href="#">Consultant Certification</a></div>
          </div>
        </div>
      </footer>
      <div className="mcta" id="mcta" aria-hidden="true">
        <p>Get your plan read<small>Report in 24–48 hours</small></p>
        <Link className="btn" href={LOGIN_HREF} tabIndex={-1}>Get started</Link>
      </div>
    </>
  )
}
