import Link from "next/link"

export function Header() {
  return (
    <>
      <div className="topbar">
        <div className="container">
          <p className="topbar__hide-sm">Vastu reports for homes across India, from your floor plan</p>
          {/* TODO before launch: replace with the real support number (here and in tel:) */}
          <a href="tel:+919309005400"><i className="ph ph-phone" aria-hidden="true"></i>+91 93090 05400</a>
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
              <li><a href="#report">Your report</a></li>
              {/* <li><a href="#consultants">Consultants</a></li> */}
              <li><a href="#property-types">Home &amp; Industrial</a></li>
              <li><a href="#pricing">Pricing</a></li>
              <li><a href="#faq">FAQ</a></li>
              <li><a href="#contact">Contact</a></li>
            </ul>
            <div className="nav__actions">
              <Link className="btn btn--gold btn--sm nav__cta" href="/order/property-type">Get my report</Link>

              <details className="menu">
                <summary aria-label="Open menu"><i className="ph ph-list" aria-hidden="true"></i>Menu</summary>
                <div className="menu__panel">
                  <ul>
                    <li><a href="#how-it-works">How it works</a></li>
                    <li><a href="#report">Your report</a></li>
                    {/* <li><a href="#consultants">Consultants</a></li> */}
                    <li><a href="#property-types">Home &amp; Industrial</a></li>
                    <li><a href="#pricing">Pricing</a></li>
                    <li><a href="#faq">FAQ</a></li>
                    <li><a href="#contact">Contact</a></li>
                  </ul>
                  <Link className="btn btn--primary btn--block" href="/order/property-type">Get my Vastu report</Link>
                </div>
              </details>
            </div>
          </nav>
        </div>
        <div className="scroll-progress" aria-hidden="true"><span></span></div>
      </header>
    </>
  )
}
