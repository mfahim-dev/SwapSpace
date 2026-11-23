import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { BrandLockup } from '../components/ui/BrandLogo'
import { APP_VERSION, FEEDBACK_FORM_URL, RELEASE_STAGE } from '../config'
import { PHONE_QUERY, useMediaQuery } from '../lib/useMediaQuery'

// The footer: who we are and the safety line on the left; help and trust links in two short
// columns; a bottom bar with the campus note and the version. It doesn't repeat the header's navigation, and
// it only links to pages that exist ("How it works" / "Trust and safety" are landing
// sections, so only signed-out visitors get them).
// Worked out once when the site loads (not on every render).
const YEAR = new Date().getFullYear()

// "Beta · v0.9.0" (just "v1.0.0" once RELEASE_STAGE is empty). The dot is hidden from screen readers.
function VersionTag() {
  return (
    <span className="site-footer__version">
      {RELEASE_STAGE && (
        <>
          {RELEASE_STAGE} <span aria-hidden="true">·</span>{' '}
        </>
      )}
      v{APP_VERSION}
    </span>
  )
}

export function SiteFooter() {
  const { session } = useAuth()
  const signedOut = session.status === 'signedOut'
  const phone = useMediaQuery(PHONE_QUERY)

  // Phones, signed in: one short row of the help and safety links (the full footer took
  // about a screen and a half at the end of every page). The landing keeps the full one.
  if (phone && session.status === 'signedIn') {
    return (
      <footer className="site-footer site-footer--compact">
        <div className="container">
          <nav aria-label="Help and safety">
            <ul className="site-footer__inline">
              <li>
                <Link to="/help">How an exchange works</Link>
              </li>
              <li>
                <Link to="/help#safety-heading">Meeting safely</Link>
              </li>
              <li>
                <Link to="/help#report-heading">How to report</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy</Link>
              </li>
              <li>
                <a href={FEEDBACK_FORM_URL}>Give feedback (Google Form)</a>
              </li>
            </ul>
          </nav>
          <p className="site-footer__fine">
            Being a campus member is a signal, not a safety guarantee, so meet at a listed campus spot.
          </p>
          <p className="site-footer__fine site-footer__line">
            <span>© {YEAR} SwapSpace · No money, no ads. Campus email only.</span>
            <VersionTag />
          </p>
        </div>
      </footer>
    )
  }

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div className="site-footer__about">
            <p className="brand">
              <BrandLockup />
            </p>
            <p className="site-footer__tagline">Share what you know. Exchange what you need.</p>
            <p>
              SwapSpace is for COMSATS Abbottabad students. Being a campus member is a signal, not a safety guarantee,
              so meet at a listed campus spot.
            </p>
          </div>

          <nav className="site-footer__column" aria-labelledby="footer-help">
            <h2 id="footer-help">Help</h2>
            <ul>
              {signedOut && (
                <li>
                  <Link to="/#how">How it works</Link>
                </li>
              )}
              <li>
                <Link to="/help">How an exchange works</Link>
              </li>
              <li>
                <Link to="/help#change-heading">Changing your mind</Link>
              </li>
              <li>
                <a href={FEEDBACK_FORM_URL}>Give feedback (Google Form)</a>
              </li>
            </ul>
          </nav>

          <nav className="site-footer__column" aria-labelledby="footer-trust">
            <h2 id="footer-trust">Trust and safety</h2>
            <ul>
              {signedOut && (
                <li>
                  <Link to="/#trust">Our promises</Link>
                </li>
              )}
              <li>
                <Link to="/help#safety-heading">Meeting safely</Link>
              </li>
              <li>
                <Link to="/help#contacts-heading">When contacts are shared</Link>
              </li>
              <li>
                <Link to="/help#report-heading">How to report</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy</Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="site-footer__bottom">
          <p>© {YEAR} SwapSpace · For COMSATS Abbottabad students</p>
          <p className="site-footer__line">
            <span>No money, no ads. Campus email only.</span>
            <VersionTag />
          </p>
        </div>
      </div>
    </footer>
  )
}
