import { getExchangeSummary } from '../api/exchanges'
import { useLoader } from '../lib/useLoader'

// How many exchanges wait for me (GET /exchange-requests/summary, the same rule as every
// "Your move" label), for the Exchanges link in the header and the phone tab bar. Refreshed
// on every page change; if it fails there's simply no count.
export function useActionCount(pathname: string, userId: string | null): number {
  const { state, previousData } = useLoader(`summary:${userId}:${pathname}`, () =>
    userId ? getExchangeSummary() : Promise.resolve(null),
  )
  // Keep the last count while the next one loads, so the badge doesn't flicker.
  const summary = state.status === 'ready' ? state.data : previousData
  return summary?.needsAction.total ?? 0
}
