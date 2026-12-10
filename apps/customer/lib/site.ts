/**
 * Public facts about the site, shared by the page metadata, robots.txt, sitemap.xml and the structured data, so search
 * engines see one consistent business. The canonical address is the bare domain over HTTPS (www redirects to it).
 */
export const SITE_URL = (process.env.SITE_URL || "https://totalvastu.com").replace(/\/+$/, "")

export const SITE = {
  name: "Total Vastu",
  url: SITE_URL,
  phone: "+91-93090-05400",
  whatsapp: "https://wa.me/919309005400",
  logo: `${SITE_URL}/landing/home/logo.svg`,
  image: `${SITE_URL}/opengraph-image.png`,
  priceInr: 2999,
  consultationFromInr: 499,
} as const

/** Google Search Console ownership code for totalvastu.com (public by design: Google reads it from the page). */
export const GOOGLE_SITE_VERIFICATION = "42X35nhFZAThc9OYmnzdfAnGM5Ncp5PG-f2GOk73blo"

/** Search phrases the landing page is written for, grouped the way the keyword plan groups them. */
export const KEYWORDS = {
  primary: ["Vastu consultant", "Vastu expert", "online Vastu consultant"],
  residential: ["home Vastu", "flat Vastu", "residential Vastu consultant"],
  commercial: ["industrial Vastu", "factory Vastu", "office Vastu"],
  transactional: ["online Vastu consultation", "Vastu consultation fees", "Vastu floor plan analysis"],
} as const
