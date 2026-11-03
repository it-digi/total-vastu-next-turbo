"use client"

import { useEffect } from "react"

/** Reveal-on-scroll, sticky header state and the mobile sticky CTA. */
export function PageEffects() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".tv")
    if (!root) return
    // reveal-on-scroll is only enabled once JS runs, so SSR content is never hidden
    root.classList.add("js")

    const rv = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in")
            rv.unobserve(e.target)
          }
        }),
      { threshold: 0.12 },
    )
    root.querySelectorAll(".rv").forEach((el) => rv.observe(el))

    const header = root.querySelector("#hd")
    const onScroll = () => header?.classList.toggle("scrolled", window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })

    const mcta = root.querySelector("#mcta")
    const vis = { top: true, cta: false }
    const mo = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        vis[e.target.id === "cta" ? "cta" : "top"] = e.isIntersecting
      })
      mcta?.classList.toggle("on", !vis.top && !vis.cta)
    })
    const top = root.querySelector("#top")
    const cta = root.querySelector("#cta")
    if (top) mo.observe(top)
    if (cta) mo.observe(cta)

    return () => {
      root.classList.remove("js")
      rv.disconnect()
      mo.disconnect()
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  return null
}
