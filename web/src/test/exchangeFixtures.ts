import type { Exchange, ExchangeOptions, ExchangeViewerCan } from '../api/exchanges'
import { SARA } from './renderWithAuth'

// Fictional exchange data for tests, matching docs/openapi.yaml.

export const ALI = { id: 'ali-0000-0000-0000-000000000001', displayName: 'Ali Raza' }
export const SARA_PERSON = { id: SARA.id, displayName: 'Sara Khan' }

const NO_CAN: ExchangeViewerCan = {
  accept: false,
  reject: false,
  withdraw: false,
  cancel: false,
  start: false,
  confirm: false,
  proposeMeeting: false,
  confirmMeeting: false,
  shareContact: false,
  removeContact: false,
}

export function makeExchange(overrides: Partial<Exchange> = {}): Exchange {
  return {
    id: 'exch-0000-0000-0000-000000000001',
    status: 'pending',
    mode: 'lend',
    note: 'Hi! I have a midterm next week and my calculator broke. I would return it right after.',
    listing: { id: 'list-1', title: 'Casio fx-991ES calculator', type: 'physical_resource', status: 'active' },
    offeredListing: null,
    returnDueOn: null,
    requester: SARA_PERSON,
    owner: ALI,
    viewerRole: 'requester',
    confirmations: { requester: null, owner: null },
    acceptedAt: null,
    endedAt: null,
    meeting: null,
    contacts: { mine: null, theirs: null, theirsShared: false, visibleUntil: null },
    nextStep: { who: 'them', code: 'awaiting_answer', label: 'Waiting for a reply' },
    viewerCan: { ...NO_CAN, withdraw: true },
    createdAt: '2026-11-08T09:00:00.000Z',
    updatedAt: '2026-11-08T09:00:00.000Z',
    events: [
      {
        id: 'ev-1',
        type: 'requested',
        fromStatus: null,
        toStatus: 'pending',
        reason: null,
        actor: SARA_PERSON,
        createdAt: '2026-11-08T09:00:00.000Z',
      },
    ],
    ...overrides,
  }
}

export const can = (flags: Partial<ExchangeViewerCan>): ExchangeViewerCan => ({ ...NO_CAN, ...flags })

// Mirrors GET /api/v1/exchange-options.
export const EXCHANGE_OPTIONS: ExchangeOptions = {
  statuses: [
    { value: 'pending', label: 'Pending' },
    { value: 'accepted', label: 'Accepted' },
    { value: 'in_progress', label: 'In progress' },
    { value: 'completed', label: 'Completed' },
    { value: 'rejected', label: 'Declined' },
    { value: 'cancelled', label: 'Cancelled' },
  ],
  events: [
    { value: 'requested', you: 'You sent a request', other: '{name} sent a request' },
    { value: 'accepted', you: 'You accepted', other: '{name} accepted' },
    { value: 'rejected', you: 'You declined', other: '{name} declined' },
    { value: 'cancelled', you: 'You cancelled the exchange', other: '{name} cancelled the exchange' },
    { value: 'started', you: 'You marked it as handed over', other: '{name} marked it as handed over' },
    { value: 'completed', you: "You confirmed, so it's completed", other: "{name} confirmed, so it's completed" },
    { value: 'meeting_proposed', you: 'You suggested a meeting', other: '{name} suggested a meeting' },
    { value: 'meeting_confirmed', you: 'You confirmed the meeting', other: '{name} confirmed the meeting' },
    { value: 'contact_shared', you: 'You shared contact details', other: '{name} shared contact details' },
  ],
  declineReasons: [
    { value: 'not_available', label: "It's no longer available" },
    { value: 'timing', label: "The timing doesn't work for me" },
    { value: 'other', label: 'Another reason' },
  ],
  cancelReasons: [
    { value: 'cant_agree_time', label: "We couldn't agree a time" },
    { value: 'not_needed', label: 'I no longer need it' },
    { value: 'other', label: 'Another reason' },
  ],
  meetingFormats: [
    { value: 'in_person', label: 'In person', description: 'At one of the campus meeting places' },
    {
      value: 'online_arranged',
      label: 'Online, arranged between you',
      description: 'You arrange the call yourselves.',
    },
  ],
  limits: {
    note: { min: 10, max: 500 },
    lendMaxDays: 120,
    maxPendingSent: 20,
    meeting: {
      maxDaysAhead: 60,
      stepMinutes: 15,
      earliestStart: '08:00',
      latestStart: '20:45',
      timeZone: 'Asia/Karachi',
    },
    contactVisibleDaysAfterCompletion: 7,
  },
}
