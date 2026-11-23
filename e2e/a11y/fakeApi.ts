import type { Page, Route } from '@playwright/test'

// A fake SwapSpace API for the accessibility check. The real website runs in a real browser,
// but every call to the API (and to Supabase) is answered here with FICTIONAL data shaped like
// docs/openapi.yaml. So the check needs no keys, no database and no live data, and every screen
// shows real-looking content (cards, badges, dialogs) for axe to inspect.
//
// Unknown API calls are answered with a 404 and recorded, so a screen that quietly ended up in
// its error state makes the check fail instead of testing the wrong thing.

export const FAKE_API_ORIGIN = 'http://localhost:4199'
export const FAKE_SUPABASE_URL = 'http://localhost:54399'
// supabase-js keeps the session under "sb-<first part of the host name>-auth-token"
export const SUPABASE_STORAGE_KEY = 'sb-localhost-auth-token'

const NOW = Date.now()
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString()
const daysAhead = (days: number) => new Date(NOW + days * 86_400_000).toISOString()

// ---- People (fictional) ----

const DHAMTOUR = { id: '3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b', slug: 'dhamtour', name: 'Dhamtour', description: null }
const MAIN = { id: '3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6c', slug: 'main', name: 'Main campus', description: null }

export const SARA_ID = '0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11' // the signed-in student
const ALI_ID = '5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60'
const SARA = { id: SARA_ID, displayName: 'Sara Khan', photoUrl: null }
const ALI = { id: ALI_ID, displayName: 'Ali Raza', photoUrl: null }

const visibility = { programme: 'everyone', semester: 'everyone', languages: 'everyone', gender: 'only_me' }

const ME = {
  id: SARA_ID,
  email: 'sp24-bcs-999@cuiatd.edu.pk',
  displayName: 'Sara Khan',
  bio: 'Third-year CS student. Happy to help with SQL.',
  savedContacts: { whatsapp: null, instagram: null },
  campus: DHAMTOUR,
  headline: 'Databases and Python',
  programme: 'BS Computer Science',
  semester: '5',
  languages: ['en', 'ur'],
  gender: null,
  visibility,
  suggested: { programme: null, semester: null },
  photo: { url: null, visibility: 'everyone', pending: null, decision: null, configured: true },
  emailNotifications: true,
  role: 'member',
  accountStatus: 'active',
  viewerCan: { moderate: false, administer: false, manageAdmins: false },
  isSuperAdmin: false,
  createdAt: daysAgo(20),
  updatedAt: daysAgo(2),
}

// ---- Reference data ----

const DAYS = [
  ['mon', 'Monday', 'Mon'],
  ['tue', 'Tuesday', 'Tue'],
  ['wed', 'Wednesday', 'Wed'],
  ['thu', 'Thursday', 'Thu'],
  ['fri', 'Friday', 'Fri'],
  ['sat', 'Saturday', 'Sat'],
  ['sun', 'Sunday', 'Sun'],
].map(([value, label, shortLabel]) => ({ value, label, shortLabel }))
const PARTS = [
  { value: 'morning', label: 'Morning', description: '8:00–12:00' },
  { value: 'afternoon', label: 'Afternoon', description: '12:00–17:00' },
  { value: 'evening', label: 'Evening', description: '17:00–21:00' },
]

const LISTING_OPTIONS = {
  types: [
    {
      value: 'physical_resource',
      label: 'Physical item',
      description: 'Books, calculators, lab kits',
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
    { value: 'fair', label: 'Fair', description: 'Clearly used, still works' },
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
  sorts: [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'title', label: 'A to Z' },
  ],
}

const CATEGORIES = [
  {
    id: 'c0000000-0000-4000-8000-000000000001',
    slug: 'programming',
    name: 'Programming & Software',
    description: null,
  },
  { id: 'c0000000-0000-4000-8000-000000000002', slug: 'databases', name: 'Databases', description: null },
  { id: 'c0000000-0000-4000-8000-000000000003', slug: 'mathematics', name: 'Mathematics', description: null },
  {
    id: 'c0000000-0000-4000-8000-000000000004',
    slug: 'general',
    name: 'General & Other',
    description: 'Calculators, stationery, lab coats, anything else',
  },
]
const category = (i: number) => ({ id: CATEGORIES[i]!.id, slug: CATEGORIES[i]!.slug, name: CATEGORIES[i]!.name })

const SPOTS = [
  { id: 'spot-0001', name: 'Dhamtour: Library entrance', description: 'By the main doors' },
  { id: 'spot-0002', name: 'Main campus: Cafeteria', description: null },
]

const PROFILE_OPTIONS = {
  semesters: Array.from({ length: 8 }, (_, i) => ({ value: String(i + 1), label: `Semester ${i + 1}` })),
  languages: [
    { value: 'en', label: 'English' },
    { value: 'ur', label: 'Urdu' },
    { value: 'ps', label: 'Pashto' },
    { value: 'hnd', label: 'Hindko' },
  ],
  genders: [
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' },
  ],
  visibilities: [
    { value: 'everyone', label: 'Everyone on campus', description: 'Any signed-in student' },
    { value: 'partners', label: 'Exchange partners', description: 'After an accepted exchange' },
    { value: 'only_me', label: 'Only me', description: 'Nobody else' },
  ],
  detailFields: ['programme', 'semester', 'languages', 'gender'],
  defaultVisibility: visibility,
  photoVisibilities: [
    { value: 'everyone', label: 'Everyone on campus', description: 'Any signed-in student' },
    { value: 'partners', label: 'Exchange partners', description: 'After an accepted exchange' },
  ],
  limits: { headlineMax: 80, bioMax: 300, languagesMax: 5, programmeMin: 2, programmeMax: 80 },
  photo: {
    rules: ['A real photo of you', 'Your face clearly visible', 'No group photos'],
    confirmation: 'This is a real photo of me and my face is clearly visible.',
    maxBytes: 5_000_000,
    minSide: 256,
    outputSize: 512,
    types: ['image/jpeg', 'image/png', 'image/webp'],
    rejectReasons: [{ value: 'face_not_visible', label: 'Face not clearly visible' }],
    statusLabels: { pending: 'Waiting for review', approved: 'Approved', rejected: 'Not approved', removed: 'Removed' },
    reviewRequired: false,
  },
}

const REPORT_OPTIONS = {
  targetTypes: ['listing', 'need', 'user'],
  reasons: {
    listing: [
      { code: 'spam', label: 'Spam or advertising', detailsRequired: false },
      { code: 'pirated', label: 'Pirated or copied material', detailsRequired: false },
      { code: 'inappropriate', label: 'Inappropriate content', detailsRequired: false },
      { code: 'other', label: 'Something else', detailsRequired: true },
    ],
    need: [
      { code: 'spam', label: 'Spam or advertising', detailsRequired: false },
      { code: 'inappropriate', label: 'Inappropriate content', detailsRequired: false },
      { code: 'other', label: 'Something else', detailsRequired: true },
    ],
    user: [
      { code: 'harassment', label: 'Harassment', detailsRequired: false },
      { code: 'no_show', label: "Didn't turn up", detailsRequired: false },
      { code: 'other', label: 'Something else', detailsRequired: true },
    ],
  },
  statuses: [
    { value: 'open', label: 'Open' },
    { value: 'dismissed', label: 'Dismissed' },
    { value: 'resolved', label: 'Resolved' },
  ],
  limits: { detailsMin: 10, detailsMax: 500, perUserPer24h: 10 },
}

const EXCHANGE_OPTIONS = {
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
    { value: 'withdrawn', you: 'You withdrew the request', other: '{name} withdrew the request' },
    { value: 'cancelled', you: 'You cancelled the exchange', other: '{name} cancelled the exchange' },
    { value: 'started', you: 'You marked it as handed over', other: '{name} marked it as handed over' },
    { value: 'confirmed', you: "You confirmed it's done", other: "{name} confirmed it's done" },
    { value: 'completed', you: "You confirmed, so it's completed", other: "{name} confirmed, so it's completed" },
    { value: 'meeting_proposed', you: 'You suggested a meeting', other: '{name} suggested a meeting' },
    { value: 'meeting_confirmed', you: 'You confirmed the meeting', other: '{name} confirmed the meeting' },
    { value: 'contact_shared', you: 'You shared contact details', other: '{name} shared contact details' },
    { value: 'contact_removed', you: 'You removed your contact details', other: '{name} removed contact details' },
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

// ---- Posts ----

const ownerView = { edit: true, archive: true, report: false }
const otherView = { edit: false, archive: false, report: true }

export const ALI_LISTING_ID = 'a1000000-0000-4000-8000-000000000001'
export const SARA_LISTING_ID = 'a1000000-0000-4000-8000-000000000002'
export const SARA_NEED_ID = 'b1000000-0000-4000-8000-000000000001'
export const ALI_NEED_ID = 'b1000000-0000-4000-8000-000000000002'
export const EXCHANGE_ID = 'e1000000-0000-4000-8000-000000000001'

function listing(over: Record<string, unknown>) {
  return {
    id: ALI_LISTING_ID,
    type: 'skill',
    title: 'Python help for beginners',
    description: 'Loops, functions and lists, practised on small exercises from the first-year course.',
    category: category(0),
    exchangeModes: ['free_help', 'skill_exchange'],
    condition: null,
    availability: ['mon_afternoon', 'wed_afternoon', 'sat_morning'],
    rightsDeclared: false,
    status: 'active',
    archivedAt: null,
    owner: { ...ALI, activeListings: 3 },
    viewerCan: otherView,
    moderation: null,
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
    ...over,
  }
}

const LISTINGS = [
  listing({}),
  listing({
    id: 'a1000000-0000-4000-8000-000000000003',
    type: 'physical_resource',
    title: 'Casio fx-991ES calculator',
    description: 'Works perfectly, spare one since I bought a new one. Can lend it for the midterms.',
    category: category(3),
    exchangeModes: ['lend', 'give_away'],
    condition: 'good',
    availability: ['tue_morning', 'thu_morning'],
    createdAt: daysAgo(3),
    updatedAt: daysAgo(3),
  }),
  listing({
    id: 'a1000000-0000-4000-8000-000000000004',
    type: 'digital_resource',
    title: 'Linear algebra notes (my own)',
    description: 'Handwritten notes for the whole course, scanned. Eigenvalues chapter is the best part.',
    category: category(2),
    exchangeModes: ['give_away'],
    rightsDeclared: true,
    availability: [],
    createdAt: daysAgo(6),
    updatedAt: daysAgo(6),
  }),
]

const SARA_LISTING = listing({
  id: SARA_LISTING_ID,
  title: 'SQL help: joins and GROUP BY',
  description: 'I can explain joins, GROUP BY and subqueries with practice queries on small tables.',
  category: category(1),
  exchangeModes: ['free_help'],
  owner: { ...SARA, activeListings: 1 },
  viewerCan: ownerView,
})

function need(over: Record<string, unknown>) {
  return {
    id: SARA_NEED_ID,
    title: 'Need help with Python loops',
    description: 'Quiz on Thursday; I keep getting stuck on nested loops and range().',
    category: category(0),
    desiredTypes: ['skill'],
    acceptableModes: ['free_help', 'skill_exchange'],
    availability: ['mon_afternoon', 'wed_afternoon'],
    status: 'open',
    closedAt: null,
    owner: SARA,
    viewerCan: { edit: true, close: true, report: false },
    moderation: null,
    createdAt: daysAgo(2),
    updatedAt: daysAgo(2),
    ...over,
  }
}
const SARA_NEED = need({})
const ALI_NEED = need({
  id: ALI_NEED_ID,
  title: 'Looking for a DLD lab kit',
  description: 'Need breadboard + logic ICs for two weeks, will return them in the same state.',
  category: category(3),
  desiredTypes: ['physical_resource'],
  acceptableModes: ['lend'],
  availability: ['tue_morning'],
  owner: ALI,
  viewerCan: { edit: false, close: false, report: true },
})

const MATCH = {
  need: { id: SARA_NEED_ID, title: SARA_NEED.title },
  listing: LISTINGS[0],
  kind: 'relevant',
  mutual: null,
  score: 99,
  reason: `Matches your need for “${SARA_NEED.title}”`,
  signals: [
    { code: 'category', label: 'Same category', detail: 'Both are in Programming & Software', points: 40 },
    { code: 'type', label: 'Skill or help', detail: 'You asked for a skill and this is one', points: 20 },
    { code: 'mode', label: 'Free help', detail: 'Both accept free help', points: 15 },
    { code: 'availability', label: 'Same times', detail: 'You are both free on Monday afternoon', points: 10 },
    { code: 'recency', label: 'New', detail: 'Posted yesterday', points: 9 },
    { code: 'campus', label: 'Same campus', detail: "You're both at Dhamtour", points: 5 },
  ],
}

// ---- Exchanges ----

const can = (flags: Record<string, boolean>) => ({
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
  ...flags,
})

// Sara asked Ali for Python help; Ali accepted and suggested a meeting; Sara hasn't confirmed yet.
const EXCHANGE = {
  id: EXCHANGE_ID,
  status: 'accepted',
  mode: 'free_help',
  note: 'Hi! Could you go through nested loops with me before Thursday’s quiz? Thank you!',
  listing: { id: ALI_LISTING_ID, title: LISTINGS[0]!.title, type: 'skill', status: 'active' },
  offeredListing: null,
  returnDueOn: null,
  requester: SARA,
  owner: ALI,
  viewerRole: 'requester',
  confirmations: { requester: null, owner: null },
  acceptedAt: daysAgo(1),
  endedAt: null,
  meeting: {
    format: 'in_person',
    spot: SPOTS[0],
    startsAt: daysAhead(2),
    proposedBy: 'owner',
    proposedAt: daysAgo(0.5),
    confirmedAt: null,
  },
  contacts: { mine: null, theirs: null, theirsShared: true, visibleUntil: null },
  nextStep: { who: 'you', code: 'confirm_meeting', label: 'Confirm the meeting Ali suggested' },
  viewerCan: can({ cancel: true, proposeMeeting: true, confirmMeeting: true, shareContact: true }),
  createdAt: daysAgo(2),
  updatedAt: daysAgo(0.5),
  events: [
    {
      id: 'ev-1',
      type: 'requested',
      fromStatus: null,
      toStatus: 'pending',
      reason: null,
      actor: SARA,
      createdAt: daysAgo(2),
    },
    {
      id: 'ev-2',
      type: 'accepted',
      fromStatus: 'pending',
      toStatus: 'accepted',
      reason: null,
      actor: ALI,
      createdAt: daysAgo(1),
    },
    {
      id: 'ev-3',
      type: 'meeting_proposed',
      fromStatus: 'accepted',
      toStatus: 'accepted',
      reason: null,
      actor: ALI,
      createdAt: daysAgo(0.5),
    },
    {
      id: 'ev-4',
      type: 'contact_shared',
      fromStatus: 'accepted',
      toStatus: 'accepted',
      reason: null,
      actor: ALI,
      createdAt: daysAgo(0.5),
    },
  ],
}

// A request Ali sent to Sara, waiting for her answer.
const RECEIVED = {
  ...EXCHANGE,
  id: 'e1000000-0000-4000-8000-000000000002',
  status: 'pending',
  mode: 'free_help',
  note: 'Could you help me understand LEFT JOIN before the lab?',
  listing: { id: SARA_LISTING_ID, title: SARA_LISTING.title, type: 'skill', status: 'active' },
  requester: ALI,
  owner: SARA,
  viewerRole: 'owner',
  acceptedAt: null,
  meeting: null,
  contacts: undefined,
  events: undefined,
  nextStep: { who: 'you', code: 'answer_request', label: 'Accept or decline the request' },
  viewerCan: can({ accept: true, reject: true }),
  createdAt: daysAgo(0.2),
  updatedAt: daysAgo(0.2),
}

const COMPLETED = {
  ...EXCHANGE,
  id: 'e1000000-0000-4000-8000-000000000003',
  status: 'completed',
  mode: 'lend',
  note: 'Can I borrow the calculator for the midterm week?',
  listing: { id: LISTINGS[1]!.id, title: LISTINGS[1]!.title, type: 'physical_resource', status: 'active' },
  returnDueOn: '2026-11-15',
  confirmations: { requester: daysAgo(8), owner: daysAgo(8) },
  endedAt: daysAgo(8),
  meeting: null,
  contacts: undefined,
  events: undefined,
  nextStep: { who: 'nobody', code: 'done', label: 'Nothing left to do' },
  viewerCan: can({}),
  createdAt: daysAgo(14),
  updatedAt: daysAgo(8),
}

const listItem = ({ contacts: _c, events: _e, ...rest }: Record<string, unknown>) => rest

const SUMMARY = {
  needsAction: { total: 2, received: 1, sent: 1 },
  items: [listItem(RECEIVED), listItem(EXCHANGE)],
  counts: {
    received: { pending: 1, accepted: 0, in_progress: 0, completed: 0, rejected: 0, cancelled: 0 },
    sent: { pending: 0, accepted: 1, in_progress: 0, completed: 1, rejected: 0, cancelled: 0 },
  },
}

const PUBLIC_ALI = {
  id: ALI_ID,
  displayName: ALI.displayName,
  headline: 'Python and web development',
  bio: 'Final-year student, I like teaching the basics.',
  campus: MAIN,
  photoUrl: null,
  details: {
    programme: 'BS Software Engineering',
    semester: { value: '7', label: 'Semester 7' },
    languages: [
      { value: 'en', label: 'English' },
      { value: 'ur', label: 'Urdu' },
    ],
    gender: null,
  },
  visibility: null,
  youExchanged: true,
  memberSince: daysAgo(40),
  activeListings: 3,
  openNeeds: 1,
  viewerCan: { report: true, edit: false },
}

// ---- Routing ----

function paged<T>(items: T[], url: URL) {
  const page = Number(url.searchParams.get('page') ?? '1')
  const limit = Number(url.searchParams.get('limit') ?? '20')
  return { items, page, limit, total: items.length, totalPages: 1 }
}

type Handler = (url: URL, method: string) => unknown

// [method, path pattern, answer]. Patterns are matched against the URL's path name.
const ROUTES: [string, RegExp, Handler][] = [
  ['GET', /^\/health$/, () => ({ status: 'ok', database: 'ok' })],
  ['GET', /^\/api\/v1\/auth\/config$/, () => ({ allowedEmailDomains: ['cuiatd.edu.pk'], supportEmail: null })],
  ['GET', /^\/api\/v1\/me$/, () => ME],
  ['GET', /^\/api\/v1\/categories$/, () => ({ items: CATEGORIES })],
  ['GET', /^\/api\/v1\/campuses$/, () => ({ items: [DHAMTOUR, MAIN] })],
  ['GET', /^\/api\/v1\/listing-options$/, () => LISTING_OPTIONS],
  ['GET', /^\/api\/v1\/profile-options$/, () => PROFILE_OPTIONS],
  ['GET', /^\/api\/v1\/report-options$/, () => REPORT_OPTIONS],
  ['GET', /^\/api\/v1\/exchange-options$/, () => EXCHANGE_OPTIONS],
  ['GET', /^\/api\/v1\/campus-spots$/, () => ({ items: SPOTS })],
  ['GET', /^\/api\/v1\/listings$/, (url) => paged(LISTINGS, url)],
  ['GET', new RegExp(`^/api/v1/listings/${SARA_LISTING_ID}$`), () => SARA_LISTING],
  ['GET', /^\/api\/v1\/listings\/[^/]+$/, (url) => LISTINGS.find((l) => url.pathname.endsWith(l.id)) ?? LISTINGS[0]],
  ['GET', /^\/api\/v1\/me\/listings$/, (url) => paged([SARA_LISTING], url)],
  ['GET', /^\/api\/v1\/needs$/, (url) => paged([ALI_NEED, SARA_NEED], url)],
  ['GET', new RegExp(`^/api/v1/needs/${ALI_NEED_ID}$`), () => ALI_NEED],
  ['GET', /^\/api\/v1\/needs\/[^/]+$/, () => SARA_NEED],
  ['GET', /^\/api\/v1\/me\/needs$/, (url) => paged([SARA_NEED], url)],
  ['GET', /^\/api\/v1\/matches$/, (url) => paged([MATCH], url)],
  ['GET', /^\/api\/v1\/exchange-requests\/summary$/, () => SUMMARY],
  [
    'GET',
    /^\/api\/v1\/exchange-requests$/,
    (url) => {
      const role = url.searchParams.get('role')
      const items = role === 'received' ? [RECEIVED] : [EXCHANGE, COMPLETED]
      return paged(items.map(listItem), url)
    },
  ],
  ['GET', /^\/api\/v1\/exchange-requests\/[^/]+$/, () => EXCHANGE],
  ['GET', /^\/api\/v1\/profiles\/[^/]+$/, () => PUBLIC_ALI],
]

// Every API call the page made that the fake doesn't know (method + path).
export type UnknownCalls = string[]

async function answer(route: Route, unknown: UnknownCalls) {
  const request = route.request()
  const url = new URL(request.url())
  const method = request.method()
  const headers = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
  }
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })

  const match = ROUTES.find(([m, pattern]) => m === method && pattern.test(url.pathname))
  if (!match) {
    unknown.push(`${method} ${url.pathname}`)
    return route.fulfill({
      status: 404,
      headers,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not in the fake API' } }),
    })
  }
  return route.fulfill({
    status: 200,
    headers,
    contentType: 'application/json',
    body: JSON.stringify(match[2](url, method)),
  })
}

// A session supabase-js accepts without asking the (fake) Supabase server: the token "expires"
// in a year, so it never tries to refresh it.
function fakeSession() {
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const exp = Math.floor(NOW / 1000) + 365 * 86_400
  const token = `${b64({ alg: 'ES256', typ: 'JWT' })}.${b64({ sub: SARA_ID, email: ME.email, exp, role: 'authenticated' })}.fake`
  return {
    access_token: token,
    refresh_token: 'fake-refresh-token',
    token_type: 'bearer',
    expires_in: 365 * 86_400,
    expires_at: exp,
    user: {
      id: SARA_ID,
      aud: 'authenticated',
      role: 'authenticated',
      email: ME.email,
      email_confirmed_at: daysAgo(20),
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: daysAgo(20),
    },
  }
}

// Puts the fake API in front of the page and, when signedIn, a fake Supabase session in its
// storage (plus "already seen" flags, so the welcome tour and first-time hints don't cover
// the page; they are checked separately).
export async function installFakeApi(page: Page, options: { signedIn: boolean; theme: 'light' | 'dark' }) {
  const unknown: UnknownCalls = []
  await page.route(`${FAKE_API_ORIGIN}/**`, (route) => answer(route, unknown))
  // Supabase is never needed for these pages; refuse anything that tries.
  await page.route(`${FAKE_SUPABASE_URL}/**`, (route) => route.abort())

  const storage: Record<string, string> = {
    'swapspace-theme': options.theme,
    [`swapspace-tour-seen-${SARA_ID}`]: 'yes',
    'swapspace-hint-request': 'dismissed',
    'swapspace-hint-exchange': 'dismissed',
  }
  if (options.signedIn) storage[SUPABASE_STORAGE_KEY] = JSON.stringify(fakeSession())
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
  }, storage)
  return unknown
}
