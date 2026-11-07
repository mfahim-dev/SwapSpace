import { Link } from 'react-router'
import { Icon } from '../components/ui/Icon'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="state-screen">
      <div className="state-screen__inner">
        <span className="icon-circle icon-circle--info">
          <Icon name="info" size={28} />
        </span>
        <h1>Page not found</h1>
        <p>The page you're looking for doesn't exist or has moved.</p>
        <div className="state-screen__actions">
          <Link to="/" className="button">
            Go to the home page
          </Link>
        </div>
      </div>
    </div>
  )
}
