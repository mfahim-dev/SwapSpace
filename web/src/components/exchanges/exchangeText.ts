import type { Exchange, ExchangeEvent, ExchangeOptions, Person } from '../../api/exchanges'
import { loadExchangeOptions } from '../../api/exchanges'
import { loadListingMeta, type ListingMeta } from '../../api/listings'
import type { IconName } from '../ui/Icon'

// Wording and lookups for exchanges (no components, so Fast Refresh stays happy).
// Labels and rules come from the API (GET /exchange-options, viewerCan, nextStep).

export interface ExchangeMeta extends ListingMeta {
  exchange: ExchangeOptions
}

let metaRequest: Promise<ExchangeMeta> | null = null
export function loadExchangeMeta(): Promise<ExchangeMeta> {
  metaRequest ??= Promise.all([loadListingMeta(), loadExchangeOptions()])
    .then(([listing, exchange]) => ({ ...listing, exchange }))
    .catch((err: unknown) => {
      metaRequest = null
      throw err
    })
  return metaRequest
}

export function resetExchangeMetaCache() {
  metaRequest = null
}

export const personName = (person: Person) => person.displayName ?? 'SwapSpace member'

export function otherPerson(exchange: Exchange): Person {
  return exchange.viewerRole === 'requester' ? exchange.owner : exchange.requester
}

export function viewerPerson(exchange: Exchange): Person {
  return exchange.viewerRole === 'requester' ? exchange.requester : exchange.owner
}

// "Your request to Ali Raza" / "Hina Shah's request"
export function directionText(exchange: Exchange): string {
  return exchange.viewerRole === 'requester'
    ? `Your request to ${personName(exchange.owner)}`
    : `${personName(exchange.requester)}'s request`
}

// History wording from the API: "You accepted" or "Ali Raza accepted".
export function eventText(event: ExchangeEvent, exchange: Exchange, options: ExchangeOptions): string {
  const text = options.events.find((e) => e.value === event.type)
  const byViewer = event.actor.id === viewerPerson(exchange).id
  if (!text) return event.type
  return byViewer ? text.you : text.other.replace('{name}', personName(event.actor))
}

const EVENT_ICONS: Record<string, IconName> = {
  requested: 'swap',
  accepted: 'check',
  rejected: 'x',
  withdrawn: 'x',
  cancelled: 'x',
  started: 'box',
  confirmed: 'checkCircle',
  completed: 'checkCircle',
  listing_archived: 'archive',
  listing_hidden: 'shield',
  account_suspended: 'ban',
  meeting_proposed: 'calendar',
  meeting_confirmed: 'calendar',
  contact_shared: 'user',
  contact_removed: 'user',
}

export const eventIcon = (type: string): IconName => EVENT_ICONS[type] ?? 'info'

export const STEPS = ['Requested', 'Accepted', 'Meeting agreed', 'Handed over', 'Completed'] as const

export function stepIndex(exchange: Exchange): number {
  switch (exchange.status) {
    case 'pending':
      return 0
    case 'accepted':
      return exchange.meeting?.confirmedAt ? 2 : 1
    case 'in_progress':
      return 3
    case 'completed':
      return 4
    default:
      return -1 // ended without completing
  }
}
