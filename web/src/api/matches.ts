import { apiFetch } from './client'
import type { Listing, Page } from './listings'

// Shapes from docs/openapi.yaml (Match, MatchSignal). Rules and sentences come from the API
// (docs/matching.md); the website only shows them. `score` is for sorting: never displayed
// (DESIGN.md: no "match %" scores).
export interface MatchSignal {
  code: string // category | type | mode | availability | recency | campus
  label: string // chip text: "Same category"
  detail: string // full sentence for "Why this suggestion?"
  points: number
}

export interface MutualMatch {
  theirNeed: { id: string; title: string }
  yourListing: { id: string; title: string }
  detail: string
}

export interface Match {
  need: { id: string; title: string }
  listing: Listing
  kind: string // relevant | mutual
  mutual: MutualMatch | null
  score: number
  reason: string
  signals: MatchSignal[]
}

// Suggestions for my open needs (all of them, or one with needId).
export function getMatches(params: { needId?: string; page?: number; limit?: number } = {}): Promise<Page<Match>> {
  const query = new URLSearchParams()
  if (params.needId) query.set('needId', params.needId)
  if (params.page && params.page > 1) query.set('page', String(params.page))
  if (params.limit) query.set('limit', String(params.limit))
  const qs = query.toString()
  return apiFetch(`/api/v1/matches${qs ? `?${qs}` : ''}`, { auth: true })
}

function dismissalPath(needId: string, listingId: string) {
  return `/api/v1/needs/${encodeURIComponent(needId)}/dismissed-listings/${encodeURIComponent(listingId)}`
}

// "Not useful": hide this listing from this need's suggestions. Undo brings it back.
export function dismissMatch(needId: string, listingId: string): Promise<void> {
  return apiFetch(dismissalPath(needId, listingId), { method: 'PUT', auth: true })
}

export function undoDismissMatch(needId: string, listingId: string): Promise<void> {
  return apiFetch(dismissalPath(needId, listingId), { method: 'DELETE', auth: true })
}
