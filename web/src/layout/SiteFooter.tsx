import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { LogoMark } from '../components/ui/Icon'

// The footer: who we are and the safety line on the left; help and trust links in two short
// columns; a bottom bar with the pilot note. It doesn't repeat the header's navigation, and
// it only links to pages that exist ("How it works" / "Trust and safety" are landing
// sections, so only signed-out visitors get them).
// Worked out once when the site loads (not on every render).
const YEAR = new Date().getFullYear()

export function SiteFooter() {
  const { session } = useAuth()
  const signedOut = session.status === 'signedOut'
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div className="site-footer__about">
            <p className="brand">
              <LogoMark size={26} />
              <span>SwapSpace</span>
            </p>
            <p className="site-footer__tagline">Share what you know. Exchange what you need.</p>
            <p>
              SwapSpace is a campus pilot. Being a campus member is a signal, not a safety guarantee, so meet at a
              listed campus spot.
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
                <Link to="/status">System status</Link>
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
            </ul>
          </nav>
        </div>

        <div className="site-footer__bottom">
          <p>© {YEAR} SwapSpace · A student pilot for one campus</p>
          <p>No money, no ads. Campus email only.</p>
        </div>
      </div>
    </footer>
  )
}
