import { Poppins } from "next/font/google"
import "./icons/style.css"
import "./landing.css"
import { Consultants } from "./home/consultants"
import { Contact, FinalCta } from "./home/contact"
import { Footer } from "./home/footer"
import { Header } from "./home/header"
import { Hero, QuickActions } from "./home/hero"
import { Faq, Pricing, PropertyTypes } from "./home/offers"
import { PageEffects } from "./home/page-effects"
import { HowItWorks, Report, Tagline } from "./home/report"

const poppins = Poppins({ subsets: ["latin", "devanagari"], weight: ["400", "500", "600"], variable: "--font-poppins" })

export function LandingPage() {
  return (
    <div className={`tv ${poppins.variable}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header />
      <main id="main">
        <Hero />
        {/* <Ticker /> */}
        <QuickActions />
        <HowItWorks />
        <Report />
        <Tagline />
        {/* <Consultants /> */}
        <PropertyTypes />
        <Pricing />
        <Faq />
        <Contact />
        <FinalCta />
      </main>
      <Footer />
      <PageEffects />
    </div>
  )
}
