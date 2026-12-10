import Link from "next/link"
import { SOLUTION_HREF } from "./links"
import { LiveCount } from "./live-count"
import { propertiesSolved } from "./properties-solved"

export function Hero() {
  return (
    <>
      {/* ===== Hero ===== */}
      <section className="hero" id="top" aria-labelledby="hero-title">
        <div className="hero__bg" aria-hidden="true"><span className="blob blob--red"></span><span className="blob blob--yellow"></span><span className="dots"></span></div>
        <div className="container">
          <div>
            {/* The pill is part of the h1 so the page's main heading names the service people search for. */}
            <h1 id="hero-title"><span className="hero__eyebrow">Online Vastu consultant</span>{" "}From floor plan to <span>final Vastu solution</span></h1>
            <ul className="hero__checks">
              <li><span className="check" aria-hidden="true"><i className="ph ph-check"></i></span>Vastu experts analyse every zone, room and entrance on your plan</li>
              <li><span className="check" aria-hidden="true"><i className="ph ph-check"></i></span>Clear Vastu corrections with remedies, no demolition</li>
              <li><span className="check" aria-hidden="true"><i className="ph ph-check"></i></span>Expert guidance on chat, call or video until you are sure</li>
            </ul>

            <div className="hero__cta">
              <a className="btn btn--gold" href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Get my Vastu solution <i className="ph ph-arrow-right" aria-hidden="true"></i></a>
              <a className="btn btn--outline" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" rel="noopener"><i className="ph ph-phone-call" aria-hidden="true"></i>Talk to an expert</a>
            </div>
            <p className="hero__price">Complete solution <strong>₹2,999</strong>, one time, GST included. Consultations from ₹499.</p>

            <p className="hero__trust"><span><i className="ph ph-house-line" aria-hidden="true"></i><span><LiveCount initial={propertiesSolved()} /> properties solved</span></span><span><span className="live-dot" aria-hidden="true"></span>Experts available today</span></p>

            <dl className="hero__facts">
              <div><dt>24 to 48 hrs</dt><dd>To your final solution</dd></div>
              <div><dt>16 zones</dt><dd>Analysed on your plan</dd></div>
              <div><dt>End to end</dt><dd>Plan to remedies</dd></div>
            </dl>
          </div>

          {/* Featured consultants. Photo is a Pexels stock image: replace with the real consultant photo (portrait, about 3:5). */}
          <div className="hero-team">
            <span className="mandala" aria-hidden="true"></span>
            <div className="trio">
              <figure className="pill pill--main" data-parallax="0.09"><img className="portrait" src="/landing/home/expert-hero.webp" alt="Vikram Malhotra, senior Vastu consultant" width="900" height="1040" fetchPriority="high" decoding="async" /></figure>
            </div>

            <a className="plan-card" href="#report" aria-label="See what your Vastu solution includes">
              <svg viewBox="0 0 140 140" role="img" aria-label="Floor plan with the 16 zone Vastu chakra marked on it" style={{ fontFamily: "var(--font-poppins), sans-serif" }}>
                <path d="M70 70L57.5 7.2A64 64 0 0 1 82.5 7.2Z" fill="#fff3d1" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L82.5 7.2A64 64 0 0 1 105.6 16.8Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L105.6 16.8A64 64 0 0 1 123.2 34.4Z" fill="#ffc928" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L123.2 34.4A64 64 0 0 1 132.8 57.5Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L132.8 57.5A64 64 0 0 1 132.8 82.5Z" fill="#fff3d1" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L132.8 82.5A64 64 0 0 1 123.2 105.6Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L123.2 105.6A64 64 0 0 1 105.6 123.2Z" fill="#fff3d1" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L105.6 123.2A64 64 0 0 1 82.5 132.8Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L82.5 132.8A64 64 0 0 1 57.5 132.8Z" fill="#fff3d1" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L57.5 132.8A64 64 0 0 1 34.4 123.2Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L34.4 123.2A64 64 0 0 1 16.8 105.6Z" fill="#fff3d1" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L16.8 105.6A64 64 0 0 1 7.2 82.5Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L7.2 82.5A64 64 0 0 1 7.2 57.5Z" fill="#fff3d1" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L7.2 57.5A64 64 0 0 1 16.8 34.4Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L16.8 34.4A64 64 0 0 1 34.4 16.8Z" fill="#fff3d1" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/><path d="M70 70L34.4 16.8A64 64 0 0 1 57.5 7.2Z" fill="#ffffff" stroke="#d71920" strokeOpacity=".45" strokeWidth=".8"/>
                <rect x="42" y="38" width="56" height="64" fill="#fffaf0" fillOpacity=".92" stroke="#5a3a22" strokeWidth="1.6"/>
                <path d="M42 66H98M70 38V66M62 66V102" fill="none" stroke="#5a3a22" strokeWidth="1"/>
                <circle cx="70" cy="70" r="3" fill="#d71920"/>
                <g fontSize="11" fontWeight="600" fill="#1f1a14" textAnchor="middle" dominantBaseline="middle"><text x="70" y="6" fill="#d71920">N</text><text x="135" y="70">E</text><text x="70" y="134">S</text><text x="5" y="70">W</text></g>
              </svg>
              <span className="plan-card__text"><strong>16 zones</strong> marked on your plan<small>See what you get <i className="ph ph-arrow-right" aria-hidden="true"></i></small></span>
            </a>

            <div className="featured-card">
              <p className="featured-card__status"><span className="live-dot" aria-hidden="true"></span>Available today</p>
              <p className="featured-card__name">Vikram Malhotra</p>
              <p className="featured-card__meta">Senior Vastu consultant · 12 years</p>
              <p className="featured-card__meta">Hindi, English</p>
              <div className="featured-card__actions">
                <Link className="btn btn--primary btn--sm" href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu"><i className="ph ph-video-camera" aria-hidden="true"></i>Book a call</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

export function TrustStrip() {
  return (
    <>
      {/* ===== Trust strip ===== */}
      <section className="trust" aria-label="Why Total Vastu">
        <div className="container">
          <ul>
            <li><span className="icon-circle"><i className="ph ph-user-check" aria-hidden="true"></i></span>End-to-end expert solution</li>
            <li><span className="icon-circle"><i className="ph ph-clock" aria-hidden="true"></i></span>Solution in 24 to 48 hours</li>
            <li><span className="icon-circle"><i className="ph ph-house-line" aria-hidden="true"></i></span>Remedies without demolition</li>
            <li><span className="icon-circle"><i className="ph ph-lock-key" aria-hidden="true"></i></span>Private and secure payments</li>
          </ul>
        </div>
      </section>
    </>
  )
}
