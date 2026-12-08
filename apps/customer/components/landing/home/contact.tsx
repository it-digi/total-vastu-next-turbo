import Link from "next/link"
import { ContactForm } from "./contact-form"

export function Contact() {
  return (
    <>
      {/* ===== Contact ===== */}
      <section className="section contact" id="contact" aria-labelledby="contact-title">
        <div className="container contact__grid">
          <div className="contact__info">
            <span className="eyebrow">Contact us</span>
            <h2 id="contact-title">Have a question? Our Vastu team will call you back</h2>
            <p>Tell us a little about your home and what you need. A Vastu expert will get in touch within one working day.</p>
            <ul className="contact__points">
              <li><i className="ph ph-phone" aria-hidden="true"></i><span><strong>Call us</strong><a href="tel:+919309005400">+91 93090 05400</a></span></li>
              <li><i className="ph ph-envelope-simple" aria-hidden="true"></i><span><strong>Email us</strong><a href="mailto:contact@totalvastu.com">contact@totalvastu.com</a></span></li>
              <li><i className="ph ph-clock" aria-hidden="true"></i><span><strong>Reply time</strong>Within one working day</span></li>
              <li><i className="ph ph-lock-simple" aria-hidden="true"></i><span><strong>Your details are private</strong>We never share your number or email</span></li>
            </ul>
          </div>


          <div className="contact__card">
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  )
}

export function FinalCta() {
  return (
    <>
      {/* ===== Final CTA ===== */}
      <section className="final-cta" aria-labelledby="final-title">
        <div className="final-cta__bg" aria-hidden="true"></div>
        <div className="container">
          <h2 id="final-title">Get your home's Vastu report in 24 to 48 hours</h2>
          <p>Share your floor plan today. Our experts take care of the rest.</p>
          <div className="hero__cta">
            <Link className="btn btn--yellow" href="/order/property-type">Get my Vastu report <i className="ph ph-arrow-right" aria-hidden="true"></i></Link>
            <a className="btn btn--outline-light" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i>Ask on WhatsApp</a>
          </div>
        </div>
      </section>
    </>
  )
}
