import { ProtectedEmail } from "./protected-email"
import { SOLUTION_HREF } from "./links"

export function Footer() {
  return (
    <>
      {/* ===== Footer ===== */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-hero">
            <p className="footer-quote">Harmony begins with <em>the right direction.</em></p>
            <div className="footer-hero__cta">
              <a className="btn btn--gold" href="tel:+919309005400"><i className="ph ph-phone-call" aria-hidden="true"></i>Call an expert</a>
              <a className="btn btn--outline-light" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i>WhatsApp us</a>
            </div>
          </div>

          <div className="footer-grid">
            <div className="footer-brand">
              <img src="/landing/home/logo-light.svg" alt="Total Vastu" width="147" height="45" />
              <p>Online Vastu consultants for homes, flats, factories and offices across India, from floor plan to final correction, by experienced Vastu experts.</p>
              <ul className="footer-marks">
                <li><i className="ph ph-seal-check" aria-hidden="true"></i>Expert checked</li>
                <li><i className="ph ph-house-line" aria-hidden="true"></i>No demolition</li>
                <li><i className="ph ph-lock-key" aria-hidden="true"></i>Private</li>
              </ul>
            </div>
            <div>
              <h3>Services</h3>
              <ul>
                <li><a href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Home Vastu solution</a></li>
                <li><a href="#property-types">Industrial and office Vastu</a></li>
                <li><a href="#how-it-works">How it works</a></li>
                <li><a href="#pricing">Vastu consultation fees</a></li>
              </ul>
            </div>
            <div>
              <h3>Help</h3>
              <ul>
                <li><a href="#faq">FAQ</a></li>
                <li><a href="#contact">Contact us</a></li>
                <li><a href="tel:+919309005400"><i className="ph ph-phone" aria-hidden="true"></i>+91 93090 05400</a></li>
                <li><ProtectedEmail /></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <p>© 2026 Total Vastu. All rights reserved.</p>
            <p>Vastu guidance is based on traditional principles. It is not structural, legal, medical or financial advice.</p>
          </div>
        </div>
      </footer>
      <a className="float-wa" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i></a>
      <button className="to-top" type="button" aria-label="Back to top"><i className="ph ph-arrow-up" aria-hidden="true"></i></button>
    </>
  )
}
