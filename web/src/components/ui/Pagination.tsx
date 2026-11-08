import { Link } from 'react-router'
import { Icon } from './Icon'

interface PaginationProps {
  page: number
  totalPages: number
  hrefFor: (page: number) => string
}

// Previous / Next links (real links, so the page number lives in the URL: refresh, back
// button and sharing all work). Hidden when everything fits on one page.
export function Pagination({ page, totalPages, hrefFor }: PaginationProps) {
  if (totalPages <= 1) return null
  const hasPrev = page > 1
  const hasNext = page < totalPages

  return (
    <nav className="pagination" aria-label="Pages">
      {hasPrev ? (
        <Link to={hrefFor(page - 1)} className="button button--secondary button--sm" rel="prev">
          <Icon name="chevronLeft" size={16} />
          Previous
        </Link>
      ) : (
        <span className="button button--secondary button--sm" aria-disabled="true">
          <Icon name="chevronLeft" size={16} />
          Previous
        </span>
      )}
      <span className="pagination__status small" aria-current="page">
        Page {page} of {totalPages}
      </span>
      {hasNext ? (
        <Link to={hrefFor(page + 1)} className="button button--secondary button--sm" rel="next">
          Next
          <Icon name="chevronRight" size={16} />
        </Link>
      ) : (
        <span className="button button--secondary button--sm" aria-disabled="true">
          Next
          <Icon name="chevronRight" size={16} />
        </span>
      )}
    </nav>
  )
}
