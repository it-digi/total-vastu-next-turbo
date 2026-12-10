import type { MetadataRoute } from "next"
import { SITE } from "../lib/site"

/** sitemap.xml: the pages we want in search results. Add new public pages (services, blog articles) here. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE.url}/`,
      lastModified: new Date("2026-12-10"),
      changeFrequency: "weekly",
      priority: 1,
      images: [SITE.image],
    },
  ]
}
