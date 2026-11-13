import type { HiddenNotice } from './appeals'
import { apiFetch } from './client'

// Shapes from docs/openapi.yaml. Enum values are plain strings on purpose: their meaning
// (labels, which modes fit which type, what's required) comes from GET /listing-options,
// so the website never hard-codes business rules and a new value from the API still shows.

export interface Category {
  id: string
  slug: string
  name: string
  description: string | null
}

export interface LabelledOption {
  value: string
  label: string
  description: string
}

export interface ListingTypeOption extends LabelledOption {
  allowedExchangeModes: string[]
  requiresCondition: boolean
  requiresRightsDeclaration: boolean
}

// One cell of the weekly availability grid, e.g. "tue_morning" (day "tue", part "morning").
export interface AvailabilitySlot extends LabelledOption {
  day: string
  part: string
}

export interface ListingOptions {
  types: ListingTypeOption[]
  exchangeModes: LabelledOption[]
  conditions: LabelledOption[]
  availability: AvailabilitySlot[]
  availabilityDays: { value: string; label: string; shortLabel: string }[] // grid rows
  availabilityParts: LabelledOption[] // grid columns
  limits: { titleMin: number; titleMax: number; descriptionMin: number; descriptionMax: number }
  sorts?: { value: string; label: string }[] // browse orders, e.g. A to Z
}

export interface Listing {
  id: string
  type: string
  title: string
  description: string
  category: { id: string; slug: string; name: string }
  exchangeModes: string[]
  condition: string | null
  availability: string[]
  rightsDeclared: boolean
  status: string
  archivedAt: string | null
  // photoUrl: their approved photo, only if they let you see it (else initials)
  owner: { id: string; displayName: string | null; photoUrl?: string | null; activeListings?: number } // the count: detail only
  // Decided by the API: show Edit/Archive only when it says so.
  // report: anyone but the owner. appeal: the owner of a hidden listing, once, in time (GET /:id only).
  viewerCan: { edit: boolean; archive: boolean; report: boolean; appeal?: boolean }
  // Only on GET /:id, for the owner and staff: why a moderator hid it (null if not hidden).
  moderation?: HiddenNotice | null
  createdAt: string
  updatedAt: string
}

export interface Page<T> {
  items: T[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface CreateListingInput {
  type: string
  categoryId: string
  title: string
  description: string
  exchangeModes: string[]
  condition?: string | null
  availability?: string[]
  rightsDeclaration?: boolean
}

// Everything except type and rightsDeclaration can change (see UpdateListing).
export type UpdateListingInput = Partial<Omit<CreateListingInput, 'type' | 'rightsDeclaration'>>

export function getCategories(): Promise<{ items: Category[] }> {
  return apiFetch('/api/v1/categories')
}

export function getListingOptions(): Promise<ListingOptions> {
  return apiFetch('/api/v1/listing-options')
}

export function createListing(input: CreateListingInput): Promise<Listing> {
  return apiFetch('/api/v1/listings', { method: 'POST', body: input, auth: true })
}

export function getListing(id: string): Promise<Listing> {
  return apiFetch(`/api/v1/listings/${encodeURIComponent(id)}`, { auth: true })
}

export function updateListing(id: string, input: UpdateListingInput): Promise<Listing> {
  return apiFetch(`/api/v1/listings/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, auth: true })
}

export function archiveListing(id: string): Promise<Listing> {
  return apiFetch(`/api/v1/listings/${encodeURIComponent(id)}/archive`, { method: 'POST', auth: true })
}

// Browse filters, named exactly like GET /api/v1/listings' query parameters.
export interface BrowseFilters {
  q?: string
  category?: string // a category slug
  type: string[]
  mode: string[]
  availability: string[]
  sort: string // a value from ListingOptions.sorts (newest, oldest, title)
  page: number
}

// The query string for a set of filters, leaving out defaults so URLs stay short.
// Used both for the API call and for the website's own URL (/listings?...).
export function browseQuery(filters: BrowseFilters): string {
  const query = new URLSearchParams()
  if (filters.q) query.set('q', filters.q)
  if (filters.category) query.set('category', filters.category)
  if (filters.type.length > 0) query.set('type', filters.type.join(','))
  if (filters.mode.length > 0) query.set('mode', filters.mode.join(','))
  if (filters.availability.length > 0) query.set('availability', filters.availability.join(','))
  if (filters.sort !== 'newest') query.set('sort', filters.sort)
  if (filters.page > 1) query.set('page', String(filters.page))
  return query.toString()
}

// `limit`: how many per page (the API caps it); e.g. 4 for "New on campus" on Home.
export function getListings(filters: BrowseFilters, limit?: number): Promise<Page<Listing>> {
  const qs = [browseQuery(filters), limit ? `limit=${limit}` : ''].filter(Boolean).join('&')
  return apiFetch(`/api/v1/listings${qs ? `?${qs}` : ''}`, { auth: true })
}

export function getMyListings(params: { status?: string; page?: number } = {}): Promise<Page<Listing>> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.page && params.page > 1) query.set('page', String(params.page))
  const qs = query.toString()
  return apiFetch(`/api/v1/me/listings${qs ? `?${qs}` : ''}`, { auth: true })
}

// ---------------------------------------------------------------------------------------
// Categories + options change rarely, so they're fetched once per visit and shared by
// every screen (form, detail, cards). A failed load is forgotten, so "Try again" refetches.
// ---------------------------------------------------------------------------------------
export interface ListingMeta {
  categories: Category[]
  options: ListingOptions
}

let metaRequest: Promise<ListingMeta> | null = null

export function loadListingMeta(): Promise<ListingMeta> {
  metaRequest ??= Promise.all([getCategories(), getListingOptions()])
    .then(([categories, options]) => ({ categories: categories.items, options }))
    .catch((err: unknown) => {
      metaRequest = null
      throw err
    })
  return metaRequest
}

// For tests: start every test with an empty cache.
export function resetListingMetaCache() {
  metaRequest = null
}

// The API's label for a value; the raw value if the API doesn't know it (never blank).
export function labelFor(options: LabelledOption[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value
}
