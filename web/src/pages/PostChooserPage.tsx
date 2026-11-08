import { Link } from 'react-router'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { Icon } from '../components/ui/Icon'
import { useDocumentTitle } from '../lib/useDocumentTitle'

// One "Post" button in the header, two kinds of post: offering vs asking.
export function PostChooserPage() {
  useDocumentTitle('Post')
  return (
    <RequireSignedIn>
      {() => (
        <div className="container page page--narrow">
          <div className="page-header">
            <h1>What would you like to post?</h1>
            <p className="muted">Offer something you have or know, or ask for something you need.</p>
          </div>
          <div className="post-choices">
            <Link to="/listings/new" className="card card--interactive post-choice">
              <span className="feature__icon">
                <Icon name="tag" size={24} />
              </span>
              <span className="post-choice__title">Offer something</span>
              <span className="post-choice__text">A book, your own notes, a calculator, or help with a subject you know.</span>
              <span className="post-choice__cta">
                Post a listing <Icon name="arrowRight" size={18} />
              </span>
            </Link>
            <Link to="/needs/new" className="card card--interactive post-choice post-choice--need">
              <span className="feature__icon">
                <Icon name="search" size={24} />
              </span>
              <span className="post-choice__title">Ask for something</span>
              <span className="post-choice__text">Looking for a book, someone's notes, or help before a quiz? Let others find your request.</span>
              <span className="post-choice__cta">
                Post a need <Icon name="arrowRight" size={18} />
              </span>
            </Link>
          </div>
        </div>
      )}
    </RequireSignedIn>
  )
}
