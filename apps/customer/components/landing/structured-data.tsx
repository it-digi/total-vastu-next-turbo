import { SITE } from "../../lib/site"
import { FAQS } from "./home/offers"

const id = (name: string) => `${SITE.url}/#${name}`

/**
 * schema.org structured data for the landing page, as one linked graph: who we are (Organization), the site
 * (WebSite), this page (WebPage + BreadcrumbList), what we sell (Service with Offers) and the FAQ (FAQPage).
 * Everything here must match what the page shows. A Person entry needs a real consultant: add one when the hero shows
 * a real consultant's name and photo.
 */
export function landingGraph() {
  const organization = {
    "@type": "Organization",
    "@id": id("organization"),
    name: SITE.name,
    url: `${SITE.url}/`,
    logo: { "@type": "ImageObject", url: SITE.logo, width: 147, height: 45 },
    image: SITE.image,
    description: "Online Vastu consultants for homes, flats, factories and offices across India.",
    telephone: SITE.phone,
    areaServed: { "@type": "Country", name: "India" },
    knowsAbout: ["Vastu Shastra", "Home Vastu", "Industrial Vastu", "Office Vastu", "Vastu floor plan analysis", "Shakti Chakra"],
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer service",
        telephone: SITE.phone,
        areaServed: "IN",
        availableLanguage: ["English", "Hindi"],
      },
    ],
  }

  const services = [
    {
      "@type": "Service",
      "@id": id("home-vastu"),
      name: "Complete Home Vastu Solution",
      serviceType: "Home Vastu consultation",
      description:
        "Vastu floor plan analysis for houses, flats and villas: Shakti Chakra and 16 zone analysis, a room by room check, step by step corrections with simple remedies and how to videos, and 3 free follow up questions, in 24 to 48 hours.",
      provider: { "@id": id("organization") },
      areaServed: { "@type": "Country", name: "India" },
      url: `${SITE.url}/#pricing`,
      offers: {
        "@type": "Offer",
        price: String(SITE.priceInr),
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
        url: `${SITE.url}/#pricing`,
        priceSpecification: { "@type": "PriceSpecification", price: String(SITE.priceInr), priceCurrency: "INR", valueAddedTaxIncluded: true },
      },
    },
    {
      "@type": "Service",
      "@id": id("consultation"),
      name: "Online Vastu Consultation",
      serviceType: "Online Vastu consultation",
      description: "Chat, voice call or video call with a Vastu consultant. Fees depend on the consultant's experience.",
      provider: { "@id": id("organization") },
      areaServed: { "@type": "Country", name: "India" },
      url: `${SITE.url}/#pricing`,
      offers: {
        "@type": "Offer",
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
        priceSpecification: { "@type": "PriceSpecification", minPrice: String(SITE.consultationFromInr), priceCurrency: "INR" },
      },
    },
    {
      "@type": "Service",
      "@id": id("industrial-vastu"),
      name: "Industrial and Commercial Vastu",
      serviceType: "Industrial Vastu consultation",
      description: "Vastu for factories, warehouses, shops and offices, planned with a senior consultant from plan review to final recommendations. Quote based on the site.",
      provider: { "@id": id("organization") },
      areaServed: { "@type": "Country", name: "India" },
      url: `${SITE.url}/#property-types`,
    },
  ]

  return {
    "@context": "https://schema.org",
    "@graph": [
      organization,
      {
        "@type": "WebSite",
        "@id": id("website"),
        url: `${SITE.url}/`,
        name: SITE.name,
        inLanguage: "en-IN",
        publisher: { "@id": id("organization") },
      },
      {
        "@type": "WebPage",
        "@id": `${SITE.url}/#webpage`,
        url: `${SITE.url}/`,
        name: "Online Vastu Consultant for Home & Factory | Total Vastu",
        inLanguage: "en-IN",
        isPartOf: { "@id": id("website") },
        about: { "@id": id("organization") },
        primaryImageOfPage: { "@type": "ImageObject", url: SITE.image, width: 1200, height: 630 },
        breadcrumb: { "@id": id("breadcrumb") },
        mainEntity: services.map((s) => ({ "@id": s["@id"] })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": id("breadcrumb"),
        itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${SITE.url}/` }],
      },
      ...services,
      {
        "@type": "FAQPage",
        "@id": id("faq"),
        isPartOf: { "@id": `${SITE.url}/#webpage` },
        mainEntity: FAQS.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
      },
    ],
  }
}

export function StructuredData() {
  // "<" is escaped so no text inside the data can close the script tag.
  const json = JSON.stringify(landingGraph()).replace(/</g, "\\u003c")
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}
