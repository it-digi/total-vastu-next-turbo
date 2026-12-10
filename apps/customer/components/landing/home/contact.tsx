import { ContactForm } from "./contact-form"
import { ProtectedEmail } from "./protected-email"
import { SOLUTION_HREF } from "./links"

export function Contact() {
  return (
    <>
      {/* ===== Contact ===== */}
      <section className="section contact" id="contact" aria-labelledby="contact-title">
        <div className="container">
          <div className="contact__panel">
            <div className="contact__grid">
              <div className="contact__info">
                <span className="eyebrow">Contact us</span>
                <h2 id="contact-title">Have a question? <em>Our Vastu team will call you back</em></h2>
                <p>Tell us a little about your property and what you need. A Vastu expert will get in touch within one working day.</p>
                <ul className="contact__points">
                  <li><i className="ph ph-phone" aria-hidden="true"></i><span><strong>Call us</strong><a href="tel:+919309005400">+91 93090 05400</a></span></li>
                  <li><i className="ph ph-envelope-simple" aria-hidden="true"></i><span><strong>Email us</strong><ProtectedEmail icon={false} /></span></li>
                  <li><i className="ph ph-clock" aria-hidden="true"></i><span><strong>Reply time</strong>Within one working day</span></li>
                  <li><i className="ph ph-lock-simple" aria-hidden="true"></i><span><strong>Your details are private</strong>We never share your number or email</span></li>
                </ul>
                <a className="contact__wa" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i>Prefer WhatsApp? Chat with us</a>
              </div>

              <div className="contact__card">
                <div className="contact__card-head">
                  <span className="contact__avail"><span className="live-dot" aria-hidden="true"></span>Experts available today</span>
                  <h3>Request a call back</h3>
                  <p>Takes less than a minute to fill in.</p>
                </div>
                <ContactForm />
              </div>
            </div>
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
          <h2 id="final-title">Get a complete Vastu solution for your property in 24 to 48 hours</h2>
          <p>Share your floor plan today. Our experts take it from analysis to a complete Vastu solution.</p>
          <div className="hero__cta">
            <a className="btn btn--yellow" href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Get my Vastu solution <i className="ph ph-arrow-right" aria-hidden="true"></i></a>
            <a className="btn btn--outline-light" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i>Ask on WhatsApp</a>
          </div>
        </div>
      </section>
    </>
  )
}
