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
  account_closing: 'logout',
  meeting_proposed: 'calendar',
  meeting_confirmed: 'calendar',
  contact_shared: 'user',
  contact_removed: 'user',
}

export const eventIcon = (type: string): IconName => EVENT_ICONS[type] ?? 'info'

// The stepper (DESIGN.md §6.8): Pending → Accepted → In progress → Completed, derived ONLY
// from the status. Labels come from the API (GET /exchange-options); these are the fallback.
export const STEP_STATUSES = ['pending', 'accepted', 'in_progress', 'completed'] as const
export const STEPS = ['Pending', 'Accepted', 'In progress', 'Completed'] as const

export function stepIndex(exchange: Pick<Exchange, 'status'>): number {
  return (STEP_STATUSES as readonly string[]).indexOf(exchange.status) // -1 = ended without completing
}

// For an exchange that ended without completing (declined, cancelled): the furthest step it
// reached before ending, read from its history (0 = it never got past Pending).
export function reachedBeforeEnd(exchange: Pick<Exchange, 'events'>): number {
  let reached = 0
  for (const event of exchange.events ?? []) {
    const index = (STEP_STATUSES as readonly string[]).indexOf(event.toStatus)
    if (index > reached && index < STEP_STATUSES.length - 1) reached = index
  }
  return reached
}
