import Link from "next/link"

export function Footer() {
  return (
    <>
      {/* ===== Footer ===== */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <img src="/landing/home/logo.svg" alt="Total Vastu" width="147" height="45" />
              <p>Vastu reports and consultations for homes across India, prepared by experienced Vastu experts.</p>
            </div>
            <div>
              <h3>Services</h3>
              <ul>
                <li><Link href="/order/property-type">Home Vastu report</Link></li>
                {/* <li><Link href="#consultants">Consultants</Link></li> */}
                <li><a href="#property-types">Industrial Vastu</a></li>
                <li><a href="#pricing">Pricing</a></li>
              </ul>
            </div>
            <div>
              <h3>Help</h3>
              <ul>
                <li><a href="#faq">FAQ</a></li>
                <li><a href="tel:+919309005400"><i className="ph ph-phone" aria-hidden="true"></i>+91 93090 05400</a></li>
                <li><a href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i>WhatsApp</a></li>
                <li><a href="mailto:contact@totalvastu.com"><i className="ph ph-envelope-simple" aria-hidden="true"></i>contact@totalvastu.com</a></li>
              </ul>
            </div>
            {/* <div>
              <h3>Policies</h3>
              <ul>
                <li><span>Privacy policy</span></li>
                <li><span>Terms of use</span></li>
                <li><span>Refund and cancellation</span></li>
                <li><span>Disclaimer</span></li>
              </ul>
            </div> */}
          </div>
          <div className="footer-bottom">
            <p>Vastu guidance is based on traditional principles. It is not structural, legal, medical or financial advice.</p>
            <p>© 2026 Total Vastu. All rights reserved.</p>
          </div>
        </div>
      </footer>
      <a className="float-wa" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i></a>
      <button className="to-top" type="button" aria-label="Back to top"><i className="ph ph-arrow-up" aria-hidden="true"></i></button>
    </>
  )
}
