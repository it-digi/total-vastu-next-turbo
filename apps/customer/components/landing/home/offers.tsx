import Link from "next/link"
import { SOLUTION_HREF } from "./links"

export function PropertyTypes() {
  return (
    <>
      {/* ===== Home & Industrial ===== */}
      <section className="section section--alt" id="property-types" aria-labelledby="types-title">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">For every property</span>
            <h2 id="types-title">Home Vastu and industrial Vastu, end to end</h2>
          </div>

          <div className="types">
            <article className="type type--home">
              <img className="type__img" src="https://images.unsplash.com/photo-1721815693498-cc28507c0ba2?auto=format&amp;fit=crop&amp;w=1000&amp;h=600&amp;q=80" alt="Modern family home, the kind of house and flat our home Vastu solution covers" width="1000" height="600" loading="lazy" decoding="async" />
              <span className="type__badge"><i className="ph ph-house-line" aria-hidden="true"></i>Homes</span>
              <h3>Home and flat Vastu</h3>
              <p>Residential Vastu for houses, flats, villas and new homes still on paper.</p>
              <ul>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Complete Vastu solution from your floor plan</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Final solution in 24 to 48 hours</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Book a consultant any time after</li>
              </ul>
              <a className="btn btn--primary" href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Get my home solution</a>
            </article>
            <article className="type type--industrial">
              <img className="type__img" src="https://images.unsplash.com/photo-1713894055910-1a8bdffc41ea?auto=format&amp;fit=crop&amp;w=1000&amp;h=600&amp;q=80" alt="Factory building, the kind of industrial site our factory and office Vastu consultants plan" width="1000" height="600" loading="lazy" decoding="async" />
              <span className="type__badge"><i className="ph ph-factory" aria-hidden="true"></i>Industrial</span>
              <h3>Factory, office and industrial Vastu</h3>
              <p>Factory Vastu, warehouses, shops and offices need a closer look. Our team takes each one end to end with you, from plan review to final recommendations.</p>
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
            <h2 id="pricing-title">Vastu consultation fees: one clear price, no hidden charges</h2>
          </div>

          <div className="pricing">
            <div className="price-card">
              <h3>Complete Home Vastu Solution</h3>
              <div className="price"><strong>₹2,999</strong><span>one time, including GST</span></div>
              <ul>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Shakti Chakra and 16 zone analysis on your plan</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Room by room check with marked floor plan</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Step by step corrections with simple remedies and how to videos</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>3 free follow up questions</li>
                <li><i className="ph ph-check-circle" aria-hidden="true"></i>Your complete solution as a PDF to keep and share</li>
              </ul>
              <a className="btn btn--primary btn--block" href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Get my Vastu solution</a>
            </div>
            <div className="price-side">
              <span className="icon-circle"><i className="ph ph-video-camera" aria-hidden="true"></i></span>
              <h3>Online Vastu consultation</h3>
              <p>Chat, call or video call with a Vastu consultant. Fees depend on the consultant's experience.</p>
              <ul className="price-side__list">
                <li><i className="ph ph-chat-circle-text" aria-hidden="true"></i>Chat</li>
                <li><i className="ph ph-phone-call" aria-hidden="true"></i>Voice call</li>
                <li><i className="ph ph-video-camera" aria-hidden="true"></i>Video call</li>
              </ul>
              <p className="price-side__fee"><strong>From ₹499</strong> per session</p>
              <Link className="btn btn--outline btn--block" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener">Talk to our Expert</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

/** Questions buyers ask before ordering a Vastu consultation. Answers are plain text: they also feed the FAQPage schema. */
export const FAQS: [question: string, answer: string][] = [
  [
    "What is Vastu Shastra, and what does a Total Vastu solution give me?",
    "Vastu Shastra is the traditional Indian science of how a building's directions, layout and five elements affect the people living or working in it. We apply it to your own floor plan and give you an end-to-end solution: an expert analysis of every zone and room, a clear view of what is working and what is not, and practical corrections for each problem.",
  ],
  [
    "How does an online Vastu consultation work?",
    "You share your floor plan and the direction of your property online. A Vastu expert analyses it remotely, marks every zone and problem on your plan, and sends your complete solution within 24 to 48 hours. If you want to discuss anything, you can talk to a Vastu consultant by chat, call or video. No site visit is needed, so it works wherever your property is.",
  ],
  [
    "Will I have to break walls or rebuild anything?",
    "No. Our remedies are non-demolition: placement of objects, colours, use of rooms, and simple corrections. Where shifting a room is the ideal fix, we say so, and we also give a remedy you can follow if shifting is not possible.",
  ],
  [
    "What do I need to share?",
    "Your floor plan and the direction of your property. An approved architect's map or PDF works best, but a clear photo of a hand drawn plan with room names is enough. If anything is unclear, our team contacts you before preparing your solution.",
  ],
  [
    "How do I find the direction of my house accurately?",
    "Use any compass app on your phone. Stand at the main entrance facing outwards, keep the phone flat, and stay a few steps away from metal doors, vehicles, electrical panels and speakers, which can disturb the reading. Then upload a photo or screenshot of the compass, or simply type the direction in degrees. You do not need a separate compass.",
  ],
  [
    "Is a south facing or west facing home bad?",
    "No direction is good or bad on its own. What matters is which of the 32 entrance zones your main door falls in, and how each of the 16 zones of your home is used. Many south and west facing homes are well balanced, and many east facing homes are not. Your solution checks this for your exact plan.",
  ],
  [
    "Does it work for flats, rented homes and plots not built yet?",
    "Yes. A flat is analysed from its own floor plan and entrance. For rented homes we focus on remedies that need no permanent changes. For a new home still on paper, it is the best time to check, because changes cost nothing before construction.",
  ],
  [
    "What is included in my Vastu solution?",
    "The true centre of your home (Brahmasthan), the 16 zone Shakti Chakra and 32 entrance zones drawn on your plan, a zone balance chart, a room by room check of the entrance, mandir, kitchen, bedrooms, toilets and stairs, a final correction plan, remedies with short how to videos, and 3 free follow up questions. You also get it as a PDF to keep and share.",
  ],
  [
    "How long does it take?",
    "Your complete solution is ready within 24 to 48 hours of payment. We notify you by SMS and email when it is ready.",
  ],
  [
    "Who prepares my solution?",
    "Every solution is prepared by trained Vastu experts and reviewed before it is sent to you. It is never an automatic computer report.",
  ],
  [
    "What if I have questions after I receive it?",
    "Your solution includes 3 free follow up questions. For a detailed discussion, you can book a chat, phone call or video call with a Vastu consultant, from ₹499 per session.",
  ],
  [
    "What are your Vastu consultation fees, and how do I pay?",
    "The complete home Vastu solution is ₹2,999, one time, including GST, with no hidden charges. You pay securely online by UPI, debit or credit card, or net banking.",
  ],
  [
    "Can Vastu guarantee results?",
    "No honest consultant can promise specific outcomes. Vastu is traditional guidance that helps you arrange your space in balance with its directions and elements. It is not structural, legal, medical or financial advice.",
  ],
  [
    "Is my information kept private?",
    "Yes. Your floor plan, address and phone number are only used to prepare your solution. They are never shared, and consultants never see your phone number.",
  ],
  [
    "Do you offer Vastu for factories, offices and shops?",
    "Yes. Industrial and commercial properties need a closer look, so our team plans each one with you directly. Contact us on WhatsApp or through the form below to get started.",
  ],
]

export function Faq() {
  return (
    <>
      {/* ===== FAQ ===== */}
      <section className="section section--alt" id="faq" aria-labelledby="faq-title">
        <div className="container">
          <div className="section-head">
            <h2 id="faq-title">Frequently asked questions</h2>
            <p>Everything you need to know about Vastu and your solution before you share your floor plan.</p>
          </div>

          <div className="faq">
            {FAQS.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
