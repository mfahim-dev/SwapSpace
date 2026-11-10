import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { LogoMark } from '../components/ui/Icon'

// A quiet footer. It doesn't repeat the header's navigation; it only links to things the
// header doesn't have: the help page (everyone), "Trust and safety" (a landing section, so
// only for visitors who can see it) and system status. Plus the safety line (DESIGN.md §8).
export function SiteFooter() {
  const { session } = useAuth()
  const signedOut = session.status === 'signedOut'
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__about">
          <p className="brand">
            <LogoMark size={24} />
            <span>SwapSpace</span>
          </p>
          <p>
            SwapSpace is a campus pilot. Being a campus member is a signal, not a safety guarantee, so meet at a listed
            campus spot.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="site-footer__links">
            <li>
              <Link to="/help">How an exchange works</Link>
            </li>
            {signedOut && (
              <li>
                <Link to="/#trust">Trust and safety</Link>
              </li>
            )}
            <li>
              <Link to="/status">System status</Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  )
}
