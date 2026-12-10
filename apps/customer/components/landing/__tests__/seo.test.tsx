import { existsSync } from "node:fs"
import { join } from "node:path"
import robots from "../../../app/robots"
import sitemap from "../../../app/sitemap"
import manifest from "../../../app/manifest"
import { metadata } from "../../../app/page"
import { FAQS } from "../home/offers"
import { landingGraph } from "../structured-data"

jest.mock("../../../app/actions/contact", () => ({ sendEnquiry: jest.fn() }))
jest.mock("next/font/google", () => ({ Poppins: () => ({ variable: "poppins" }), Fraunces: () => ({ variable: "fraunces" }) }))

type Node = Record<string, unknown> & { "@type": string; "@id"?: string }

describe("landing page SEO", () => {
  it("robots.txt lets crawlers reach the landing page, keeps private areas out and points at the sitemap", () => {
    const r = robots()
    const rule = Array.isArray(r.rules) ? r.rules[0]! : r.rules
    expect(rule.allow).toBe("/")
    expect(rule.disallow).not.toContain("/")
    expect(rule.disallow).toEqual(expect.arrayContaining(["/api/", "/account", "/order/", "/reports", "/sign-in"]))
    expect(r.sitemap).toBe("https://totalvastu.com/sitemap.xml")
  })

  it("the sitemap lists the canonical home page on https without www", () => {
    const urls = sitemap().map((e) => e.url)
    expect(urls).toContain("https://totalvastu.com/")
    for (const u of urls) expect(u).toMatch(/^https:\/\/totalvastu\.com\//)
  })

  it("the web manifest names the site and has a home screen icon", () => {
    const m = manifest()
    expect(m.short_name).toBe("Total Vastu")
    for (const size of ["192x192", "512x512"]) expect(m.icons?.some((i) => i.sizes === size && i.purpose === "any")).toBe(true)
    expect(m.icons?.some((i) => i.purpose === "maskable")).toBe(true)
    for (const i of m.icons ?? []) if (i.src.startsWith("/pwa/")) expect(existsSync(join(__dirname, "../../../public", i.src))).toBe(true)
    expect(existsSync(join(__dirname, "../../../app/apple-icon.png"))).toBe(true)
  })

  it("is indexable, with a canonical URL and every keyword group", () => {
    expect(metadata.robots).toMatchObject({ index: true, follow: true })
    expect(metadata.alternates?.canonical).toBe("/")
    const keywords = metadata.keywords as string[]
    for (const k of ["Vastu consultant", "home Vastu", "industrial Vastu", "online Vastu consultation"]) expect(keywords).toContain(k)
  })

  it("the structured data is one linked graph whose references all resolve", () => {
    const graph = landingGraph()["@graph"] as Node[]
    const types = graph.map((n) => n["@type"])
    for (const t of ["Organization", "WebSite", "WebPage", "BreadcrumbList", "Service", "FAQPage"]) expect(types).toContain(t)
    const ids = new Set(graph.map((n) => n["@id"]))
    const refs = JSON.stringify(graph).match(/\{"@id":"[^"]+"\}/g) ?? []
    for (const ref of refs) expect(ids).toContain(JSON.parse(ref)["@id"])
  })

  it("the prices in the structured data match the page", () => {
    const graph = landingGraph()["@graph"] as Node[]
    const home = graph.find((n) => n["@id"]?.endsWith("#home-vastu")) as { offers: { price: string; priceCurrency: string } }
    expect(home.offers).toMatchObject({ price: "2999", priceCurrency: "INR" })
  })

  it("the FAQ structured data has exactly the questions shown on the page", () => {
    const faq = (landingGraph()["@graph"] as Node[]).find((n) => n["@type"] === "FAQPage") as { mainEntity: { name: string }[] }
    expect(faq.mainEntity.map((q) => q.name)).toEqual(FAQS.map(([q]) => q))
  })
})
