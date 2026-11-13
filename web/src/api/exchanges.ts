import { apiFetch } from './client'
import type { Page } from './listings'

// Exchange requests (M4). Shapes from docs/openapi.yaml. The API decides everything:
// who may do what (`viewerCan`), whose turn it is (`nextStep`), and every label
// (GET /exchange-options). The website only shows it and sends the person's choices.

export type ExchangeParty = 'requester' | 'owner'

export interface ExchangeListingSummary {
  id: string
  title: string
  type: string
  status: string
}

export interface Person {
  id: string
  displayName: string | null
  photoUrl?: string | null // on single-exchange answers, if they let you see it
}

export interface ExchangeViewerCan {
  accept: boolean
  reject: boolean
  withdraw: boolean
  cancel: boolean
  start: boolean
  confirm: boolean
  proposeMeeting: boolean
  confirmMeeting: boolean
  shareContact: boolean
  removeContact: boolean
}

export interface NextStep {
  who: 'you' | 'them' | 'nobody'
  code: string
  label: string
}

export interface CampusSpot {
  id: string
  name: string
  description: string | null
}

export interface Meeting {
  format: string // "in_person" | "online_arranged"
  spot: CampusSpot | null
  startsAt: string | null
  proposedBy: ExchangeParty
  proposedAt: string // sent back when confirming, so you confirm exactly what you saw
  confirmedAt: string | null
}

export interface SharedContacts {
  whatsapp: { number: string; display: string; url: string } | null
  instagram: { handle: string; display: string; url: string } | null
  email: { address: string; url: string } | null
  sharedAt: string
  updatedAt: string
}

export interface Contacts {
  mine: SharedContacts | null
  theirs: SharedContacts | null // only when BOTH have shared (mutual reveal)
  theirsShared: boolean
  visibleUntil: string | null
}

export interface ExchangeEvent {
  id: string
  type: string
  fromStatus: string | null
  toStatus: string
  reason: { code: string; label: string } | null
  actor: Person
  createdAt: string
}

export interface Exchange {
  id: string
  status: string
  mode: string
  note: string
  listing: ExchangeListingSummary
  offeredListing: ExchangeListingSummary | null
  returnDueOn: string | null // "YYYY-MM-DD", campus date
  requester: Person
  owner: Person
  viewerRole: ExchangeParty
  confirmations: { requester: string | null; owner: string | null }
  acceptedAt: string | null
  endedAt: string | null
  meeting: Meeting | null
  contacts?: Contacts // detail only
  nextStep: NextStep
  viewerCan: ExchangeViewerCan
  createdAt: string
  updatedAt: string
  events?: ExchangeEvent[] // detail only
}

export type StatusCounts = Record<string, number>

export interface ExchangeSummary {
  needsAction: { total: number; received: number; sent: number }
  items: Exchange[]
  counts: { received: StatusCounts; sent: StatusCounts }
}

export interface Option {
  value: string
  label: string
}

export interface ExchangeOptions {
  statuses: Option[]
  events: { value: string; you: string; other: string }[]
  declineReasons: Option[]
  cancelReasons: Option[]
  meetingFormats: { value: string; label: string; description: string }[]
  limits: {
    note: { min: number; max: number }
    lendMaxDays: number
    maxPendingSent: number
    meeting: {
      maxDaysAhead: number
      stepMinutes: number
      earliestStart: string // "08:00"
      latestStart: string // "20:45"
      timeZone: string // "Asia/Karachi"
    }
    contactVisibleDaysAfterCompletion: number
  }
}

export interface CreateExchangeInput {
  listingId: string
  mode: string
  note: string
  offeredListingId?: string
  returnDueOn?: string
}

export interface MeetingInput {
  format: string
  spotId?: string
  startsAt?: string // ISO with offset
}

export interface ContactInput {
  whatsapp?: string
  instagram?: string
  uniEmail?: boolean
  saveToProfile?: boolean
}

const path = (id: string, rest = '') => `/api/v1/exchange-requests/${encodeURIComponent(id)}${rest}`

export function getExchangeOptions(): Promise<ExchangeOptions> {
  return apiFetch('/api/v1/exchange-options')
}

export function getCampusSpots(): Promise<{ items: CampusSpot[] }> {
  return apiFetch('/api/v1/campus-spots', { auth: true })
}

export function createExchange(input: CreateExchangeInput): Promise<Exchange> {
  return apiFetch('/api/v1/exchange-requests', { method: 'POST', body: input, auth: true })
}

export interface ExchangeListQuery {
  role?: 'sent' | 'received'
  status?: string[]
  page?: number
  limit?: number
}

export function listExchanges(query: ExchangeListQuery = {}): Promise<Page<Exchange>> {
  const params = new URLSearchParams()
  if (query.role) params.set('role', query.role)
  if (query.status?.length) params.set('status', query.status.join(','))
  if (query.page && query.page > 1) params.set('page', String(query.page))
  if (query.limit) params.set('limit', String(query.limit))
  const qs = params.toString()
  return apiFetch(`/api/v1/exchange-requests${qs ? `?${qs}` : ''}`, { auth: true })
}

export function getExchangeSummary(): Promise<ExchangeSummary> {
  return apiFetch('/api/v1/exchange-requests/summary', { auth: true })
}

export function getExchange(id: string): Promise<Exchange> {
  return apiFetch(path(id), { auth: true })
}

export function acceptExchange(id: string): Promise<Exchange> {
  return apiFetch(path(id, '/accept'), { method: 'POST', auth: true })
}

export function declineExchange(id: string, reason?: string): Promise<Exchange> {
  return apiFetch(path(id, '/reject'), { method: 'POST', body: reason ? { reason } : {}, auth: true })
}

export function withdrawExchange(id: string): Promise<Exchange> {
  return apiFetch(path(id, '/withdraw'), { method: 'POST', auth: true })
}

// in_progress = "handed over", completed = "I confirm it's done", cancelled needs a reason.
export function changeExchangeStatus(id: string, status: string, reason?: string): Promise<Exchange> {
  return apiFetch(path(id, '/status'), { method: 'POST', body: reason ? { status, reason } : { status }, auth: true })
}

export function proposeMeeting(id: string, input: MeetingInput): Promise<Exchange> {
  return apiFetch(path(id, '/meeting'), { method: 'PUT', body: input, auth: true })
}

export function confirmMeeting(id: string, proposedAt: string): Promise<Exchange> {
  return apiFetch(path(id, '/meeting/confirm'), { method: 'POST', body: { proposedAt }, auth: true })
}

export function shareContact(id: string, input: ContactInput): Promise<Exchange> {
  return apiFetch(path(id, '/contact'), { method: 'PUT', body: input, auth: true })
}

export function removeContact(id: string): Promise<Exchange> {
  return apiFetch(path(id, '/contact'), { method: 'DELETE', auth: true })
}

// Cached once per visit (labels and limits are constants on the server).
let optionsPromise: Promise<ExchangeOptions> | null = null
export function loadExchangeOptions(): Promise<ExchangeOptions> {
  optionsPromise ??= getExchangeOptions().catch((err: unknown) => {
    optionsPromise = null // a failed load can be retried
    throw err
  })
  return optionsPromise
}

export function statusLabel(options: ExchangeOptions, status: string): string {
  return options.statuses.find((s) => s.value === status)?.label ?? status
}
