import { Link } from 'react-router'
import { Icon } from '../ui/Icon'
import { Segmented } from '../ui/Segmented'

// Shared top of "My posts": title, Post button and the Listings | Needs switch.
export function MyPostsHeader({ current }: { current: 'listings' | 'needs' }) {
  return (
    <>
      <div className="page-header page-header--with-action">
        <div>
          <h1>My posts</h1>
          <p className="muted">Everything you've offered or asked for. Archived and closed posts are hidden from others.</p>
        </div>
        <Link to="/post" className="button">
          <Icon name="plus" size={18} />
          Post
        </Link>
      </div>
      <Segmented
        label="Kind of post"
        items={[
          { label: 'Listings', to: '/me/listings', current: current === 'listings' },
          { label: 'Needs', to: '/me/needs', current: current === 'needs' },
        ]}
      />
    </>
  )
}
