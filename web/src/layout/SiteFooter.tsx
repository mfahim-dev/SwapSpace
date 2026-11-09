import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { LogoMark } from '../components/ui/Icon'

// A quiet footer. It doesn't repeat the header's navigation; it only links to things the
// header doesn't have. "How it works" and "Trust and safety" are sections of the landing
// page, so they're only offered to visitors who can see that page. Safety, Privacy and
// "Report a problem" pages are added when they exist.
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
          <p>A student-run pilot for one university campus. No money, private by default.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="site-footer__links">
            {signedOut && (
              <>
                <li>
                  <Link to="/#how">How it works</Link>
                </li>
                <li>
                  <Link to="/#trust">Trust and safety</Link>
                </li>
              </>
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
