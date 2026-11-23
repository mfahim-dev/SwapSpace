import type { Category, Listing, ListingMeta, ListingOptions } from '../api/listings'
import type { Need } from '../api/needs'
import { SARA } from './renderWithAuth'

const DAYS = [
  { value: 'mon', label: 'Monday', shortLabel: 'Mon' },
  { value: 'tue', label: 'Tuesday', shortLabel: 'Tue' },
  { value: 'wed', label: 'Wednesday', shortLabel: 'Wed' },
  { value: 'thu', label: 'Thursday', shortLabel: 'Thu' },
  { value: 'fri', label: 'Friday', shortLabel: 'Fri' },
  { value: 'sat', label: 'Saturday', shortLabel: 'Sat' },
  { value: 'sun', label: 'Sunday', shortLabel: 'Sun' },
]
const PARTS = [
  { value: 'morning', label: 'Morning', description: '8:00–12:00' },
  { value: 'afternoon', label: 'Afternoon', description: '12:00–17:00' },
  { value: 'evening', label: 'Evening', description: '17:00–21:00' },
]

// Mirrors GET /api/v1/listing-options and /categories from the API (fictional data).
export const OPTIONS: ListingOptions = {
  types: [
    {
      value: 'physical_resource',
      label: 'Physical item',
      description: 'Books, lab kits, drawing tools',
      allowedExchangeModes: ['swap', 'lend', 'give_away'],
      requiresCondition: true,
      requiresRightsDeclaration: false,
    },
    {
      value: 'digital_resource',
      label: 'Digital notes',
      description: 'Your own original notes',
      allowedExchangeModes: ['swap', 'give_away'],
      requiresCondition: false,
      requiresRightsDeclaration: true,
    },
    {
      value: 'skill',
      label: 'Skill or help',
      description: 'Tutoring, programming help',
      allowedExchangeModes: ['skill_exchange', 'free_help'],
      requiresCondition: false,
      requiresRightsDeclaration: false,
    },
  ],
  exchangeModes: [
    { value: 'swap', label: 'Swap', description: 'Trade it for something of yours' },
    { value: 'lend', label: 'Lend', description: 'Borrow it and return it by an agreed date' },
    { value: 'give_away', label: 'Give away', description: 'Free, nothing expected back' },
    { value: 'skill_exchange', label: 'Skill exchange', description: 'Help in return for help or an item' },
    { value: 'free_help', label: 'Free help', description: 'Help with nothing expected back' },
  ],
  conditions: [
    { value: 'new', label: 'New', description: 'Unused' },
    { value: 'good', label: 'Good', description: 'Some wear, fully usable' },
  ],
  availability: DAYS.flatMap((day) =>
    PARTS.map((part) => ({
      value: `${day.value}_${part.value}`,
      label: `${day.label} ${part.label.toLowerCase()}`,
      description: `${day.shortLabel}, ${part.description}`,
      day: day.value,
      part: part.value,
    })),
  ),
  availabilityDays: DAYS,
  availabilityParts: PARTS,
  limits: { titleMin: 5, titleMax: 80, descriptionMin: 20, descriptionMax: 2000 },
}

export const CATEGORIES: Category[] = [
  {
    id: '7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f01',
    slug: 'programming',
    name: 'Programming & Software',
    description: null,
  },
  { id: '7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f02', slug: 'databases', name: 'Databases', description: null },
  {
    id: '7d1c2a9e-0f3b-4c6d-8e2a-1b3c5d7e9f03',
    slug: 'general',
    name: 'General & Other',
    description: 'Calculators, stationery, lab coats, anything else',
  },
]

export const META: ListingMeta = { categories: CATEGORIES, options: OPTIONS }

// A complete profile: display name + campus (both required to post or request).
export const DHAMTOUR = {
  id: '3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b',
  slug: 'dhamtour',
  name: 'Dhamtour',
  description: null,
}
export const SARA_WITH_NAME = { ...SARA, displayName: 'Sara K.', campus: DHAMTOUR }

export function makeListing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: '3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c',
    type: 'skill',
    title: 'SQL help for beginners',
    description: 'I can explain joins, GROUP BY and subqueries with practice queries.',
    category: { id: CATEGORIES[1]!.id, slug: 'databases', name: 'Databases' },
    exchangeModes: ['free_help'],
    condition: null,
    availability: ['sat_morning'],
    rightsDeclared: false,
    status: 'active',
    archivedAt: null,
    owner: { id: SARA.id, displayName: 'Sara K.' },
    viewerCan: { edit: true, archive: true, report: false },
    createdAt: '2026-11-08T10:00:00.000Z',
    updatedAt: '2026-11-08T10:00:00.000Z',
    ...overrides,
  }
}

export function makeNeed(overrides: Partial<Need> = {}): Need {
  return {
    id: '4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d',
    title: 'Need help with SQL joins',
    description: 'Quiz on Thursday; I keep mixing up LEFT and INNER joins.',
    category: { id: CATEGORIES[1]!.id, slug: 'databases', name: 'Databases' },
    desiredTypes: ['skill'],
    acceptableModes: ['free_help'],
    availability: ['tue_morning'],
    status: 'open',
    closedAt: null,
    owner: { id: SARA.id, displayName: 'Sara K.' },
    viewerCan: { edit: true, close: true, report: false },
    createdAt: '2026-11-08T10:00:00.000Z',
    updatedAt: '2026-11-08T10:00:00.000Z',
    ...overrides,
  }
}
