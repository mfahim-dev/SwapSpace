import { Segmented } from '../ui/Segmented'

// Shared top of "My posts": title, Post button and the Listings | Needs switch.
export function MyPostsHeader({ current }: { current: 'listings' | 'needs' }) {
  return (
    <>
      {/* No Post button here: it's always in the header. */}
      <div className="page-header">
        <h1>My posts</h1>
        <p className="muted">
          Everything you've offered or asked for. Archived and closed posts are hidden from others.
        </p>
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
