import type { BrowseFilters } from '../api/listings'

// Reads the browse filters from the page URL (/listings?q=sql&type=skill&page=2).
// The website only parses the shape here; whether a value is VALID is the API's call
// (an unknown category from an old link comes back as a 400 with a clear message).
export function parseBrowseParams(params: URLSearchParams): BrowseFilters {
  const list = (name: string) =>
    (params.get(name) ?? '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
  const page = Number.parseInt(params.get('page') ?? '1', 10)
  return {
    q: params.get('q')?.trim() || undefined,
    category: params.get('category')?.trim() || undefined,
    type: list('type'),
    mode: list('mode'),
    availability: list('availability'),
    sort: params.get('sort')?.trim() || 'newest', // unknown values: the API answers 400 and the page offers Clear
    page: Number.isFinite(page) && page > 1 ? page : 1,
  }
}

// How many filters are switched on (search and sort don't count), for "Filters (3)".
export function activeFilterCount(filters: BrowseFilters): number {
  return (
    (filters.category ? 1 : 0) +
    (filters.type.length > 0 ? 1 : 0) +
    (filters.mode.length > 0 ? 1 : 0) +
    (filters.availability.length > 0 ? 1 : 0)
  )
}

export function hasAnyFilter(filters: BrowseFilters): boolean {
  return Boolean(filters.q) || activeFilterCount(filters) > 0
}
