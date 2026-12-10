import type { MetadataRoute } from "next"
import { SITE_URL } from "../lib/site"

/**
 * robots.txt: the public pages are open to every crawler; signed-in areas, the order flow and the API are not worth
 * crawling (they only redirect to sign-in). Those pages also carry a noindex tag of their own.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/account", "/order/", "/reports", "/payments", "/sign-in"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
