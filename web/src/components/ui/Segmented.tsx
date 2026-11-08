import { Link } from 'react-router'

interface SegmentedProps {
  label: string // what the group is about, for screen readers
  items: { label: string; to: string; current: boolean }[]
}

// A row of links drawn as a segmented control (e.g. Listings | Needs). They're real links
// with aria-current, so the choice lives in the URL and the back button works.
export function Segmented({ label, items }: SegmentedProps) {
  return (
    <nav className="segmented" aria-label={label}>
      {items.map((item) => (
        <Link key={item.to} to={item.to} className="segmented__item" aria-current={item.current ? 'page' : undefined}>
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
