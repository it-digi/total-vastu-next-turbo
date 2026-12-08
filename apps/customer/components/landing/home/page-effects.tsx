"use client"

import { useEffect } from "react"

const REVEAL = [
  ".section-head", ".trust li", ".step", ".steps-cta", ".sample", ".feature", ".tagline .container > *",
  ".consultant", ".consultants-foot", ".type", ".price-card", ".price-side", ".faq details", ".contact__info", ".contact__card",
  ".final-cta .container > *",
]

/** Scrollspy, progress bar, header shrink, parallax, reveal on scroll, card tilt and the mobile menu. */
export function PageEffects() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".tv")
    if (!root) return
    const all = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector))
    const abort = new AbortController()
    const { signal } = abort
    const observers: { disconnect(): void }[] = []
    const timers: number[] = []
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    // Reveal styles only apply once JS runs, so server-rendered content is never stuck hidden.
    root.classList.add("js")

    const header = root.querySelector<HTMLElement>(".site-header")
    const bar = root.querySelector<HTMLElement>(".scroll-progress span")
    const toTop = root.querySelector<HTMLElement>(".to-top")
    const navLinks = all('.nav__links a[href^="#"], .menu__panel a[href^="#"]')
    const sections = [...new Set(navLinks.map((a) => a.getAttribute("href")!.slice(1)))]
      .map((id) => document.getElementById(id))
      .filter((el) => el !== null)
    const parallax = all("[data-parallax]")

    let frame = 0
    const update = () => {
      frame = 0
      const y = window.scrollY
      const max = document.documentElement.scrollHeight - innerHeight
      if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`
      header?.classList.toggle("is-stuck", y > 40)
      toTop?.classList.toggle("is-visible", y > 700)

      const line = (header?.offsetHeight ?? 80) + innerHeight * 0.25
      const current = sections.filter((s) => {
        const r = s.getBoundingClientRect()
        return r.top <= line && r.bottom > line
      })[0]
      for (const a of navLinks) {
        const on = a.getAttribute("href") === `#${current?.id}`
        a.classList.toggle("is-active", on)
        if (on) a.setAttribute("aria-current", "true")
        else a.removeAttribute("aria-current")
      }

      if (reduce) return
      for (const el of parallax) {
        const r = el.getBoundingClientRect()
        if (r.bottom < -100 || r.top > innerHeight + 100) continue
        const offset = (r.top + r.height / 2 - innerHeight / 2) * -Number(el.dataset.parallax)
        el.style.setProperty("--py", `${offset.toFixed(1)}px`)
      }
    }
    const schedule = () => {
      frame ||= requestAnimationFrame(update)
    }
    addEventListener("scroll", schedule, { passive: true, signal })
    addEventListener("resize", schedule, { signal })
    update()
    toTop?.addEventListener("click", () => scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }), { signal })

    const menu = root.querySelector<HTMLDetailsElement>(".menu")
    document.addEventListener(
      "click",
      (e) => {
        const target = e.target as Element
        if (menu && (!menu.contains(target) || target.closest("a"))) menu.open = false
      },
      { signal },
    )

    const targets = REVEAL.flatMap((selector) =>
      all(selector).map((el, i) => {
        el.classList.add("reveal")
        el.style.setProperty("--d", `${(i % 4) * 90}ms`)
        if (el.matches(".sample, .type--home, .contact__info")) el.classList.add("reveal--left")
        if (el.matches(".type--industrial, .contact__card")) el.classList.add("reveal--right")
        return el
      }),
    )
    const canTilt = !reduce && matchMedia("(hover: hover)").matches
    // Consultant cards tilt with the pointer, but only after their reveal transition has finished.
    const reveal = (el: HTMLElement) => {
      el.classList.add("is-in")
      if (el.matches(".consultant")) timers.push(window.setTimeout(() => el.classList.add("is-done"), reduce ? 0 : 1000))
    }
    const steps = root.querySelector(".steps")
    if (reduce) {
      targets.forEach(reveal)
      steps?.classList.add("is-drawn")
    } else {
      const io = new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (!e.isIntersecting) return
            reveal(e.target as HTMLElement)
            io.unobserve(e.target)
          }),
        { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
      )
      targets.forEach((el) => io.observe(el))
      const line = new IntersectionObserver(
        ([e]) => {
          if (!e?.isIntersecting) return
          steps?.classList.add("is-drawn")
          line.disconnect()
        },
        { threshold: 0.3 },
      )
      if (steps) line.observe(steps)
      observers.push(io, line)
    }

    if (canTilt)
      for (const card of all(".consultant")) {
        card.addEventListener(
          "pointermove",
          (e) => {
            if (!card.classList.contains("is-done")) return
            const r = card.getBoundingClientRect()
            const x = (e.clientX - r.left) / r.width - 0.5
            const y = (e.clientY - r.top) / r.height - 0.5
            card.style.transform = `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-10px)`
          },
          { signal },
        )
        card.addEventListener("pointerleave", () => (card.style.transform = ""), { signal })
      }

    return () => {
      abort.abort()
      cancelAnimationFrame(frame)
      timers.forEach(clearTimeout)
      observers.forEach((o) => o.disconnect())
      root.classList.remove("js")
    }
  }, [])

  return null
}
