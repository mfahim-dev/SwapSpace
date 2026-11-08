import { Link } from 'react-router'
import { LogoMark } from '../components/ui/Icon'

// Three columns (DESIGN.md §9): about · explore · trust. Only links to pages that exist;
// Safety, Privacy and "Report a problem" are added when those pages are built.
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__grid">
        <div className="site-footer__about">
          <p className="brand">
            <LogoMark size={24} />
            <span>SwapSpace</span>
          </p>
          <p>A resource and skill exchange for university students. No money, private by default.</p>
        </div>
        <nav aria-label="Explore">
          <h2>Explore</h2>
          <ul>
            <li>
              <Link to="/listings">Browse listings</Link>
            </li>
            <li>
              <Link to="/needs">Browse needs</Link>
            </li>
            <li>
              <Link to="/#how">How it works</Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Trust">
          <h2>Trust</h2>
          <ul>
            <li>
              <Link to="/#trust">Trust and safety</Link>
            </li>
            <li>
              <Link to="/status">System status</Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="site-footer__bottom">
        <div className="container">
          <p>A university community project. Student pilot for campus members only.</p>
        </div>
      </div>
    </footer>
  )
}
