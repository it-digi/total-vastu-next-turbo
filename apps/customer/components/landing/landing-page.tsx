import { Fraunces, Poppins } from "next/font/google"
import "./icons/style.css"
import "./landing.css"
import "./premium.css"
import { Contact, FinalCta } from "./home/contact"
import { Footer } from "./home/footer"
import { Header } from "./home/header"
import { Hero, TrustStrip } from "./home/hero"
import { Faq, Pricing, PropertyTypes } from "./home/offers"
import { PageEffects } from "./home/page-effects"
import { HowItWorks, Report, Tagline } from "./home/report"
import { StructuredData } from "./structured-data"

const poppins = Poppins({ subsets: ["latin", "devanagari"], weight: ["400", "500", "600"], variable: "--font-poppins" })
const fraunces = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-display" })

export function LandingPage() {
  return (
    <div className={`tv ${poppins.variable} ${fraunces.variable}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header />
      <main id="main">
        <Hero />
        <TrustStrip />
        <HowItWorks />
        <Report />
        <Tagline />
        <PropertyTypes />
        <Pricing />
        <Faq />
        <Contact />
        <FinalCta />
      </main>
      <Footer />
      <PageEffects />
      <StructuredData />
    </div>
  )
}
