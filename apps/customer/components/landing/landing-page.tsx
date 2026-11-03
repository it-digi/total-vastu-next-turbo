import "./landing.css"
import { Header } from "./home/header"
import { Hero, Services } from "./home/hero"
import { Explorer } from "./home/explorer"
import { HowItWorks } from "./home/how-it-works"
import { Remedies } from "./home/remedies"
import { Cta, Faq, Footer } from "./home/faq-cta-footer"
import { PageEffects } from "./home/page-effects"

export function LandingPage() {
  return (
    <div className="tv">
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">
        <Hero />
        <Services />
        <Explorer />
        <HowItWorks />
        <Remedies />
        <Faq />
        <Cta />
      </main>
      <Footer />
      <PageEffects />
    </div>
  )
}
