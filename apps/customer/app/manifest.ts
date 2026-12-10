import type { MetadataRoute } from "next"

/** Web app manifest: name, colours and icons used when the site is saved to a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Total Vastu: Online Vastu Consultant",
    short_name: "Total Vastu",
    description: "Online Vastu consultation for homes, flats, factories and offices, from floor plan to final Vastu solution.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbf6ec",
    theme_color: "#d71920",
    lang: "en-IN",
    // The gold Ganesha emblem from the Total Vastu logo on brand red. "maskable" keeps it inside Android's safe circle.
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  }
}
