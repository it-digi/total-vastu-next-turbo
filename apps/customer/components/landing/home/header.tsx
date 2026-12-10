import { ProtectedEmail } from "./protected-email"
import { SOLUTION_HREF } from "./links"

export function Header() {
  return (
    <>
      <div className="topbar">
        <div className="container">
          <p className="topbar__note topbar__hide-sm"><span className="topbar__om" aria-hidden="true">ॐ</span>End-to-end Vastu solutions for homes and industries</p>
          <div className="topbar__links">
            <ProtectedEmail className="topbar__hide-sm" />
            {/* TODO before launch: replace with the real support number (here and in tel:) */}
            <a href="tel:+919309005400"><i className="ph ph-phone" aria-hidden="true"></i>+91 93090 05400</a>
          </div>
        </div>
      </div>

      {/* ===== Header ===== */}
      <header className="site-header">
        <div className="container">
          <a className="brand" href="#top" aria-label="Total Vastu home">
            <img src="/landing/home/logo.svg" alt="Total Vastu" width="147" height="45" />
          </a>

          <nav className="nav" aria-label="Main">
            <ul className="nav__links">
              <li><a href="#how-it-works">How it works</a></li>
              <li><a href="#report">What you get</a></li>
              <li><a href="#property-types">Home &amp; Industrial</a></li>
              <li><a href="#pricing">Pricing</a></li>
              <li><a href="#faq">FAQ</a></li>
              <li><a href="#contact">Contact</a></li>
            </ul>
            <div className="nav__actions">
              <a className="btn btn--primary btn--sm nav__cta" href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Get my solution<i className="ph ph-arrow-right" aria-hidden="true"></i></a>

              <details className="menu">
                <summary aria-label="Open menu"><i className="ph ph-list" aria-hidden="true"></i>Menu</summary>
                <div className="menu__panel">
                  <ul>
                    <li><a href="#how-it-works">How it works</a></li>
                    <li><a href="#report">What you get</a></li>
                    <li><a href="#property-types">Home &amp; Industrial</a></li>
                    <li><a href="#pricing">Pricing</a></li>
                    <li><a href="#faq">FAQ</a></li>
                    <li><a href="#contact">Contact</a></li>
                  </ul>
                  <a className="btn btn--primary btn--block" href={SOLUTION_HREF} target="_blank" rel="noopener noreferrer">Get my Vastu solution</a>
                </div>
              </details>
            </div>
          </nav>
        </div>
        <span className="site-header__rule" aria-hidden="true"></span>
        <div className="scroll-progress" aria-hidden="true"><span></span></div>
      </header>
    </>
  )
}
