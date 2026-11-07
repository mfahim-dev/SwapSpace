import { Link } from 'react-router'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <p>SwapSpace · Share what you know. Exchange what you need.</p>
        <p>
          Student pilot · campus members only · <Link to="/status">System status</Link>
        </p>
      </div>
    </footer>
  )
}
