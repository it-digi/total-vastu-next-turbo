import Link from "next/link"

export function PropertyTypes() {
  return (
    <>
      {/* ===== Home & Industrial ===== */}
      <section className="section section--alt" id="property-types" aria-labelledby="types-title">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">For every property</span>
            <h2 id="types-title">Homes online, factories with our team</h2>
          </div>

          <div className="types">
            <article className="type type--home">
              <img className="type__img" src="https://images.unsplash.com/photo-1721815693498-cc28507c0ba2?auto=format&amp;fit=crop&amp;w=1000&amp;h=600&amp;q=80" alt="A modern family home" loading="lazy" />
              <span className="type__badge"><i className="ph ph-house-line" aria-hidden="true"></i>Homes</span>
              <h3>Residential</h3>
              <p>Houses, flats, villas and new homes still on paper.</p>
              <ul>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Complete report from your floor plan</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Delivered in 24 to 48 hours</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Book a consultant any time after</li>
              </ul>
              <Link className="btn btn--primary" href="/order/property-type">Get my home report</Link>
            </article>
            <article className="type type--industrial">
              <img className="type__img" src="https://images.unsplash.com/photo-1713894055910-1a8bdffc41ea?auto=format&amp;fit=crop&amp;w=1000&amp;h=600&amp;q=80" alt="Exterior of a factory building" loading="lazy" />
              <span className="type__badge"><i className="ph ph-factory" aria-hidden="true"></i>Industrial</span>
              <h3>Industrial and commercial</h3>
              <p>Factories, warehouses, shops and offices need a closer look. Our team plans each one with you directly.</p>
              <ul>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Personal discussion with a senior consultant</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Quote based on your site and needs</li>
              </ul>
              <a className="btn btn--yellow" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener"><i className="ph ph-whatsapp-logo" aria-hidden="true"></i>Connect with us on WhatsApp</a>
            </article>
          </div>
        </div>
      </section>
    </>
  )
}

export function Pricing() {
  return (
    <>
      {/* ===== Pricing ===== */}
      <section className="section" id="pricing" aria-labelledby="pricing-title">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Pricing</span>
            <h2 id="pricing-title">One clear price, no hidden charges</h2>
          </div>

          <div className="pricing">
            <div className="price-card">
              <h3>Complete Home Vastu Report</h3>
              <div className="price"><strong>₹1,499</strong><span>one time, including GST</span></div>
              <ul>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Shakti Chakra and 16 zone analysis on your plan</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Room by room check with marked floor plan</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Simple remedies with how to videos</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>3 free follow up questions</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>PDF report to keep and share with family</li>
              </ul>
              <Link className="btn btn--primary btn--block" href="/order/property-type">Get my Vastu report</Link>
            </div>
            <div className="price-side">
              <span className="icon-circle"><i className="ph ph-video-camera" aria-hidden="true"></i></span>
              <h3>Consultation</h3>
              <p>Chat, call or video call with a Vastu consultant. Fees depend on the consultant's experience.</p>
              <p><strong>From ₹499 per session</strong></p>
              <Link className="btn btn--outline btn--block" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener">Talk to our Expert</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

export function Faq() {
  return (
    <>
      {/* ===== FAQ ===== */}
      <section className="section section--alt" id="faq" aria-labelledby="faq-title">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Questions</span>
            <h2 id="faq-title">Frequently asked questions</h2>
          </div>

          <div className="faq">
            <details>
              <summary>Do I need an approved architect's map?</summary>
              <p>No. An approved map works best, but a clear photo of a hand drawn plan with room names is enough. If anything is unclear, our team will contact you before preparing the report.</p>
            </details>
            <details>
              <summary>How do I find the direction of my house?</summary>
              <p>Our website uses your phone's built in compass. We show you where to stand and which way to point your phone, step by step. You do not need a separate compass.</p>
            </details>
            <details>
              <summary>How long does the report take?</summary>
              <p>Your report is ready within 24 to 48 hours of payment. We notify you by SMS and email when it is ready.</p>
            </details>
            <details>
              <summary>Will I have to break walls or rebuild anything?</summary>
              <p>No. We focus on practical remedies such as colours, placement of items and simple corrections. Where shifting a room is the best option, we say so and also give a remedy if it is not possible.</p>
            </details>
            <details>
              <summary>Who prepares my report?</summary>
              <p>Every report is prepared and checked by trained Vastu experts. It is not sent to you until it has been reviewed.</p>
            </details>
            <details>
              <summary>What if I do not understand something in my report?</summary>
              <p>You can ask free follow up questions after you receive your report. For a detailed discussion, you can book a chat, call or video call with a consultant.</p>
            </details>
            <details>
              <summary>Is my information kept private?</summary>
              <p>Yes. Your floor plan, address and phone number are only used to prepare your report. Consultants never see your phone number.</p>
            </details>
            <details>
              <summary>Do you cover factories and offices?</summary>
              <p>Yes. For industrial and commercial properties, contact us on WhatsApp and our team will plan the consultation with you directly.</p>
            </details>
          </div>
        </div>
      </section>
    </>
  )
}
