import { Link } from 'react-router'
import { LogoMark } from '../components/ui/Icon'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <p className="brand" style={{ fontSize: '1rem' }}>
          <LogoMark size={22} />
          <span>SwapSpace</span>
        </p>
        <p>
          Student pilot · campus members only · <Link to="/status">System status</Link>
        </p>
      </div>
    </footer>
  )
}
