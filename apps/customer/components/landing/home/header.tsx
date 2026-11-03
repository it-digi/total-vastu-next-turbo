"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { LOGIN_HREF } from "./data"

const NAV = [
  ["plan", "Floor plan"],
  ["elements", "Five elements"],
  ["process", "How it works"],
  ["remedies", "Remedies"],
  ["faq", "FAQs"],
] as const

export function Header() {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState("")

  useEffect(() => {
    document.querySelector(".tv")?.classList.toggle("lock", open)
    return () => document.querySelector(".tv")?.classList.remove("lock")
  }, [open])

  useEffect(() => {
    const spy = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id)
        }),
      { rootMargin: "-45% 0px -50% 0px" },
    )
    NAV.forEach(([id]) => {
      const el = document.getElementById(id)
      if (el) spy.observe(el)
    })
    const top = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting && e.boundingClientRect.top > 0) setActive("")
      },
      { rootMargin: "-45% 0px -50% 0px" },
    )
    const hero = document.getElementById("top")
    if (hero) top.observe(hero)

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    const mq = matchMedia("(min-width:1021px)")
    const onMq = (e: MediaQueryListEvent) => e.matches && setOpen(false)
    addEventListener("keydown", onKey)
    mq.addEventListener("change", onMq)
    return () => {
      spy.disconnect()
      top.disconnect()
      removeEventListener("keydown", onKey)
      mq.removeEventListener("change", onMq)
    }
  }, [])

  return (
    <>
      <header className="hd" id="hd">
        <div className="w">
          <Link className="logo" href="/" aria-label="Total Vastu home">
            <img src="/landing/logo-home.png" alt="Total Vastu" />
          </Link>
          <nav className="mn" aria-label="Primary">
            {NAV.map(([id, label]) => (
              <a key={id} href={`#${id}`} className={active === id ? "act" : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <Link className="btn sm" href={LOGIN_HREF}>
            Get your report
          </Link>
          <button
            type="button"
            className="mb"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="dr"
            onClick={() => setOpen((o) => !o)}
          >
            <span />
          </button>
        </div>
      </header>
      <div className="dr" id="dr" hidden={!open}>
        <nav aria-label="Mobile">
          {NAV.map(([id, label]) => (
            <a key={id} className="l" href={`#${id}`} onClick={() => setOpen(false)}>
              {label} <span>→</span>
            </a>
          ))}
        </nav>
        <Link className="btn" href={LOGIN_HREF}>
          Get your Vastu report
        </Link>
      </div>
    </>
  )
}
