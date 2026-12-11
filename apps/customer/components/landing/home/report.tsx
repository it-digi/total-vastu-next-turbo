import { SOLUTION_HREF } from "./links"

export function HowItWorks() {
  return (
    <>
      {/* ===== How it works ===== */}
      <section className="section" id="how-it-works" aria-labelledby="how-title">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">How it works</span>
            <h2 id="how-title">From floor plan to final solution, in three steps</h2>
            <p>An online Vastu consultation with no app to install and no site visit. Share your floor plan from your phone and our Vastu experts take it all the way to a clear solution.</p>
          </div>

          <ol className="steps">
            <li className="step">
              <div className="step__top"><div className="step__num" aria-hidden="true">1</div><i className="ph ph-upload-simple step__icon" aria-hidden="true"></i></div>
              <h3>Share your floor plan</h3>
              <p>Upload your approved map, a PDF, or even a clear photo of a hand drawn plan. Then use your phone's compass to record the direction of your house. We guide you on screen.</p>
            </li>
            <li className="step">
              <div className="step__top"><div className="step__num" aria-hidden="true">2</div><i className="ph ph-magnifying-glass step__icon" aria-hidden="true"></i></div>
              <h3>Our experts analyse it</h3>
              <p>A Vastu expert marks the centre of your home, draws the Shakti Chakra and checks every zone, room and entrance against Vastu principles.</p>
            </li>
            <li className="step">
              <div className="step__top"><div className="step__num" aria-hidden="true">3</div><i className="ph ph-file-text step__icon" aria-hidden="true"></i></div>
              <h3>Get your complete solution</h3>
              <p>Within 24 to 48 hours you get a complete solution for your property: every problem marked on your plan, what to change, and easy remedies with short how-to videos.</p>
            </li>
          </ol>

          <div className="steps-cta">
            <a className="btn btn--primary" href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Discuss Your Vastu Needs &amp; Get Solutions on WhatsApp <i className="ph ph-arrow-right" aria-hidden="true"></i></a>
          </div>
        </div>
      </section>
    </>
  )
}

export function Report() {
  return (
    <>
      {/* ===== What the solution includes ===== */}
      <section className="section section--alt" id="report" aria-labelledby="report-title">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">What you get</span>
            <h2 id="report-title">Every zone read. Every fix mapped.</h2>
            <p>A complete Vastu floor plan analysis: everything a Vastu expert checks on a site visit, taken all the way to clear corrections and remedies you can act on, with every finding marked on your own floor plan.</p>
          </div>

          <div className="report-grid">
            <figure className="sample" aria-labelledby="sample-caption">
              <div className="sample__head">
                <span className="sample__title" id="sample-caption">Sample: Shakti Chakra on a floor plan</span>
                <span className="tag"><i className="ph ph-compass" aria-hidden="true"></i>16 zones</span>
              </div>
              <svg viewBox="-16 -16 512 512" role="img" aria-label="A floor plan with the 16 zone Shakti Chakra drawn over it. The kitchen falls in the North East zone and is highlighted." style={{ fontFamily: "var(--font-poppins), sans-serif" }}>
                {/* NE zone highlight */}
                <path d="M240 240L348.9 77.0A196 196 0 0 1 403.0 131.1Z" fill="#ffc928" fillOpacity="0.35"/>
                {/* Plan */}
                <g fill="none" stroke="#1f1a14" strokeWidth="3">
                  <rect x="120" y="90" width="240" height="300" fill="#fffaf0" fillOpacity="0.6"/>
                </g>
                <rect x="270" y="90" width="90" height="90" fill="#d71920" fillOpacity="0.16"/>
                <g fill="none" stroke="#1f1a14" strokeWidth="1.6">
                  <path d="M120 180H360M270 90V180M120 290H360M220 180V290M300 180V290M300 230H360M240 290V390"/>
                </g>
                <rect x="270" y="90" width="90" height="90" fill="none" stroke="#d71920" strokeWidth="3"/>
                {/* Room labels */}
                <g fontSize="12" fill="#5a4f43" textAnchor="middle">
                  <text x="195" y="139">Drawing room</text>
                  <text x="315" y="139" fill="#d71920" fontWeight="600">Kitchen</text>
                  <text x="170" y="239">Bedroom</text>
                  <text x="260" y="270">Lobby</text>
                  <text x="330" y="209">Toilet</text>
                  <text x="330" y="264">Mandir</text>
                  <text x="180" y="344">Bedroom</text>
                  <text x="300" y="344">Bedroom</text>
                </g>
                {/* Chakra */}
                <circle cx="240" cy="240" r="196" fill="none" stroke="#d71920" strokeWidth="1.5"/>
                <circle cx="240" cy="240" r="218" fill="none" stroke="#5a4f43" strokeWidth="1"/>
                <path d="M247.8 200.8L278.2 47.8M262.2 206.7L348.9 77.0M273.3 217.8L403.0 131.1M279.2 232.2L432.2 201.8M279.2 247.8L432.2 278.2M273.3 262.2L403.0 348.9M262.2 273.3L348.9 403.0M247.8 279.2L278.2 432.2M232.2 279.2L201.8 432.2M217.8 273.3L131.1 403.0M206.7 262.2L77.0 348.9M200.8 247.8L47.8 278.2M200.8 232.2L47.8 201.8M206.7 217.8L77.0 131.1M217.8 206.7L131.1 77.0M232.2 200.8L201.8 47.8" stroke="#d71920" strokeWidth="1" strokeOpacity="0.55" fill="none"/>
                <path d="M240.0 22.0L240.0 34.0M259.0 22.8L258.5 28.8M277.9 25.3L275.8 37.1M296.4 29.4L294.9 35.2M314.6 35.1L310.5 46.4M332.1 42.4L329.6 47.9M349.0 51.2L343.0 61.6M365.0 61.4L361.6 66.3M380.1 73.0L372.4 82.2M394.1 85.9L389.9 90.1M407.0 99.9L397.8 107.6M418.6 115.0L413.7 118.4M428.8 131.0L418.4 137.0M437.6 147.9L432.1 150.4M444.9 165.4L433.6 169.5M450.6 183.6L444.8 185.1M454.7 202.1L442.9 204.2M457.2 221.0L451.2 221.5M458.0 240.0L446.0 240.0M457.2 259.0L451.2 258.5M454.7 277.9L442.9 275.8M450.6 296.4L444.8 294.9M444.9 314.6L433.6 310.5M437.6 332.1L432.1 329.6M428.8 349.0L418.4 343.0M418.6 365.0L413.7 361.6M407.0 380.1L397.8 372.4M394.1 394.1L389.9 389.9M380.1 407.0L372.4 397.8M365.0 418.6L361.6 413.7M349.0 428.8L343.0 418.4M332.1 437.6L329.6 432.1M314.6 444.9L310.5 433.6M296.4 450.6L294.9 444.8M277.9 454.7L275.8 442.9M259.0 457.2L258.5 451.2M240.0 458.0L240.0 446.0M221.0 457.2L221.5 451.2M202.1 454.7L204.2 442.9M183.6 450.6L185.1 444.8M165.4 444.9L169.5 433.6M147.9 437.6L150.4 432.1M131.0 428.8L137.0 418.4M115.0 418.6L118.4 413.7M99.9 407.0L107.6 397.8M85.9 394.1L90.1 389.9M73.0 380.1L82.2 372.4M61.4 365.0L66.3 361.6M51.2 349.0L61.6 343.0M42.4 332.1L47.9 329.6M35.1 314.6L46.4 310.5M29.4 296.4L35.2 294.9M25.3 277.9L37.1 275.8M22.8 259.0L28.8 258.5M22.0 240.0L34.0 240.0M22.8 221.0L28.8 221.5M25.3 202.1L37.1 204.2M29.4 183.6L35.2 185.1M35.1 165.4L46.4 169.5M42.4 147.9L47.9 150.4M51.2 131.0L61.6 137.0M61.4 115.0L66.3 118.4M73.0 99.9L82.2 107.6M85.9 85.9L90.1 90.1M99.9 73.0L107.6 82.2M115.0 61.4L118.4 66.3M131.0 51.2L137.0 61.6M147.9 42.4L150.4 47.9M165.4 35.1L169.5 46.4M183.6 29.4L185.1 35.2M202.1 25.3L204.2 37.1M221.0 22.8L221.5 28.8" stroke="#5a4f43" strokeWidth="1"/>
                {/* Centre (Brahm Bindu) */}
                <circle cx="240" cy="240" r="6" fill="#d71920"/>
                {/* Direction labels */}
                <g fontSize="15" fontWeight="600" fill="#1f1a14" textAnchor="middle" dominantBaseline="middle">
                  <text x="240" y="4" fill="#d71920">N</text>
                  <text x="404" y="76">NE</text>
                  <text x="476" y="240">E</text>
                  <text x="404" y="404">SE</text>
                  <text x="240" y="476">S</text>
                  <text x="76" y="404">SW</text>
                  <text x="4" y="240">W</text>
                  <text x="76" y="76">NW</text>
                </g>
              </svg>
              <figcaption className="sample__note">
                <i className="ph ph-warning-circle" aria-hidden="true"></i>
                <span><strong>Kitchen in the North East zone.</strong> Your solution says where to shift it, or gives simple remedies if it stays.</span>
              </figcaption>
            </figure>
            <div className="features features--two">
              <article className="feature">
                <span className="icon-circle"><i className="ph ph-crosshair" aria-hidden="true"></i></span>
                <h3>Centre of your home</h3>
                <p>We find the Brahm Bindu, the true centre of your plot, which every other reading depends on.</p>
              </article>
              <article className="feature">
                <span className="icon-circle"><i className="ph ph-compass" aria-hidden="true"></i></span>
                <h3>Shakti Chakra, 16 zones</h3>
                <p>All 16 directions and 32 entrance zones drawn over your plan, so you can see exactly where each area falls.</p>
              </article>
              <article className="feature">
                <span className="icon-circle"><i className="ph ph-chart-bar" aria-hidden="true"></i></span>
                <h3>Zone balance chart</h3>
                <p>See which zones of your home are balanced, which are short and which are in excess, in one easy chart.</p>
              </article>
              <article className="feature">
                <span className="icon-circle"><i className="ph ph-door-open" aria-hidden="true"></i></span>
                <h3>Room by room check</h3>
                <p>Main entrance, mandir, kitchen, bedrooms, toilets and stairs, each graded for its zone with a clear verdict on what to change.</p>
              </article>
              <article className="feature">
                <span className="icon-circle"><i className="ph ph-play-circle" aria-hidden="true"></i></span>
                <h3>Remedies with videos</h3>
                <p>For every problem, either where to shift it or a simple remedy, with a short video that shows you how.</p>
              </article>
              <article className="feature">
                <span className="icon-circle"><i className="ph ph-chats-circle" aria-hidden="true"></i></span>
                <h3>Free follow up questions</h3>
                <p>Not sure about something? Ask us. Your solution includes 3 free follow up questions, so nothing is left open.</p>
              </article>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

export function Tagline() {
  return (
    <>
      {/* ===== Tagline ===== */}
      <section className="tagline" aria-label="Our approach">
        <div className="tagline__bg" aria-hidden="true"></div>
        <div className="container">
          <span className="tagline__om" aria-hidden="true">ॐ</span>
          <p>Vastu made simple. <span>One clear solution for your property,</span> and remedies you can follow today.</p>
        </div>
      </section>
    </>
  )
}
