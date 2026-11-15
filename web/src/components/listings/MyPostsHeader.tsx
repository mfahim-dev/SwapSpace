import type { ReactNode } from 'react'
import { Segmented } from '../ui/Segmented'

// Shared top of "My posts": title, the Listings | Needs switch and the page's status chips
// (the same toolbar as Exchanges: pill switch on the left, filter chips on the right).
export function MyPostsHeader({ current, children }: { current: 'listings' | 'needs'; children?: ReactNode }) {
  return (
    <>
      {/* No Post button here: it's always in the header. */}
      <div className="page-header">
        <h1>My posts</h1>
        <p className="muted">
          Everything you've offered or asked for. Archived and closed posts are hidden from others.
        </p>
      </div>
      <div className="list-toolbar">
        <Segmented
          label="Kind of post"
          items={[
            { label: 'Listings', to: '/me/listings', current: current === 'listings' },
            { label: 'Needs', to: '/me/needs', current: current === 'needs' },
          ]}
        />
        {children}
      </div>
    </>
  )
}
