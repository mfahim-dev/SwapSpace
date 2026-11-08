import type { ReactNode } from 'react'
import { loadListingMeta, type ListingMeta } from '../../api/listings'
import { useLoader } from '../../lib/useLoader'
import { LoadingScreen } from '../ui/Feedback'
import { ErrorState } from '../ui/StateMessage'

// Loads categories + listing options (cached) before showing a listing screen.
export function ListingMetaGate({ children }: { children: (meta: ListingMeta) => ReactNode }) {
  const { state, reload } = useLoader('listing-meta', loadListingMeta)
  if (state.status === 'loading') return <LoadingScreen message="Loading…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        <ErrorState title="We couldn't load this page" error={state.error} onRetry={reload} />
      </div>
    )
  }
  return <>{children(state.data)}</>
}
