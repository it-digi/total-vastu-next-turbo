import Link from "next/link"
// Placeholder profiles from the design (dummy names and photos): replace with real consultants before launch.
const CONSULTANTS = [
  { img: "rajesh", name: "Rajesh Kapoor", role: "Vastu consultant, homes", years: 8, langs: ["Hindi", "English"], fee: "₹499", busy: null },
  { img: "gopal", name: "Gopal Verma", role: "Vastu consultant, homes", years: 15, langs: ["Hindi", "English"], fee: "₹599", busy: null },
  { img: "dinesh", name: "Dinesh Arora", role: "Senior Vastu consultant, offices", years: 22, langs: ["Hindi", "English"], fee: "₹999", busy: "Back at 6 PM" },
  { img: "jignesh", name: "Jignesh Patel", role: "Vastu consultant, new homes", years: 12, langs: ["Hindi", "Gujarati"], fee: "₹649", busy: null },
] as const

const ACTIONS = [
  ["Chat", "Chat with", "chat-circle-text", "ico-btn"],
  ["Call", "Call", "phone-call", "ico-btn"],
  ["Video", "Video call", "video-camera", "ico-btn ico-btn--primary"],
] as const

export function Consultants() {
  return (
    <>
      {/* ===== Consultants ===== */}
      <section className="section consultants-sec" id="consultants" aria-labelledby="consultants-title">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Talk to an expert</span>
            <h2 id="consultants-title">Speak with an experienced Vastu consultant</h2>
            <p>After your report, book a chat, phone call or video call. Show your home on video and get your questions answered by a consultant.</p>
          </div>

          {/* Placeholder profiles (dummy names and photos): replace with real consultant data from the client */}
          <div className="consultants">
            {CONSULTANTS.map((c) => (
              <article className="consultant" key={c.img}>
                <div className="consultant__photo">
                  <img src={`/landing/home/consultants/${c.img}.webp`} width="600" height="694" alt={`${c.name}, Vastu consultant`} loading="lazy" />
                  {c.busy ? (
                    <span className="consultant__status consultant__status--busy"><i className="ph ph-clock" aria-hidden="true"></i>{c.busy}</span>
                  ) : (
                    <span className="consultant__status"><span className="live-dot" aria-hidden="true"></span>Available</span>
                  )}
                </div>
                <div className="consultant__body">
                  <h3>{c.name}</h3>
                  <p className="consultant__role">{c.role}</p>
                  <p className="consultant__years"><i className="ph ph-seal-check" aria-hidden="true"></i>{c.years} years experience</p>
                  <ul className="chips" aria-label="Languages">{c.langs.map((l) => <li key={l}>{l}</li>)}</ul>
                  <p className="consultant__fee"><span>Fee</span><strong>{c.fee}</strong><small>per session</small></p>
                  <div className="consultant__actions">
                    {ACTIONS.map(([tip, verb, icon, cls]) => (
                      <Link key={tip} className={cls} href="https://wa.me/919309005400?text=Hello%20Total%20Vastu%2C%20I%20need%20help%20with%20Vastu" target="_blank" aria-label={`${verb} ${c.name}`} data-tip={tip}><i className={`ph ph-${icon}`} aria-hidden="true"></i></Link>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="consultants-foot">
            <p><i className="ph ph-shield-check" aria-hidden="true"></i>All calls happen through Total Vastu. Your phone number stays private.</p>
            {/* <Link className="btn btn--outline" href="/consultants">See all consultants <i className="ph ph-arrow-right" aria-hidden="true"></i></Link> */}
          </div>
        </div>
      </section>
    </>
  )
}
