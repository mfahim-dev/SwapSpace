import type { AppealRow } from '../api/appeals'
import type { ReportCase, ReportCaseRow } from '../api/moderation'
import type { ReportOptions } from '../api/reports'
import { SARA } from './renderWithAuth'

// Fictional staff data for the moderation screens.

export const MODERATOR = {
  ...SARA,
  displayName: 'Hamza Ali',
  role: 'moderator',
  viewerCan: { moderate: true, administer: false },
}
export const ADMIN = {
  ...SARA,
  displayName: 'Muhammad Fahim',
  role: 'admin',
  viewerCan: { moderate: true, administer: true, manageAdmins: true },
  isSuperAdmin: true,
}
export const MEMBER = { ...SARA, displayName: 'Sara Khan', viewerCan: { moderate: false, administer: false } }

const listingReasons = [
  { code: 'spam_scam', label: 'Spam or scam', detailsRequired: false },
  { code: 'pirated', label: 'Pirated or copyrighted material', detailsRequired: false },
  { code: 'money', label: 'Asking for money', detailsRequired: false },
  { code: 'other', label: 'Other', detailsRequired: true },
]

export const MODERATION_OPTIONS: ReportOptions = {
  targetTypes: ['listing', 'need', 'user'],
  reasons: {
    listing: listingReasons,
    need: listingReasons.filter((r) => r.code !== 'pirated'),
    user: [
      { code: 'spam_scam', label: 'Spam or scam', detailsRequired: false },
      { code: 'harassment', label: 'Harassment or misuse of contact details', detailsRequired: false },
      { code: 'other', label: 'Other', detailsRequired: true },
    ],
  },
  statuses: [
    { value: 'open', label: 'Open' },
    { value: 'dismissed', label: 'Dismissed' },
    { value: 'resolved', label: 'Resolved' },
  ],
  limits: { detailsMin: 10, detailsMax: 500, perUserPer24h: 10 },
  moderation: {
    actionLabels: {
      dismiss_reports: 'Dismissed the reports',
      hide_listing: 'Hid the listing',
      hide_need: 'Hid the need',
      restore_listing: 'Restored the listing',
      restore_need: 'Restored the need',
      suspend_account: 'Suspended the account',
      view_exchange: 'Opened the linked exchange',
    },
    dismissReasons: [
      { code: 'no_rule_broken', label: 'No rule was broken' },
      { code: 'not_enough_info', label: 'Not enough information to act' },
    ],
    restoreReasons: [{ code: 'hidden_by_mistake', label: 'Hidden by mistake' }],
    reinstateReasons: [
      { code: 'suspended_by_mistake', label: 'Suspended by mistake' },
      { code: 'appeal_accepted', label: 'Appeal accepted' },
    ],
    roleReasons: [
      { code: 'appointed', label: 'Appointed for the pilot' },
      { code: 'stepped_down', label: 'Stepped down' },
    ],
    roles: [
      { value: 'member', label: 'Member' },
      { value: 'moderator', label: 'Moderator' },
      { value: 'admin', label: 'Admin' },
    ],
    superAdminLabel: 'Super admin',
    transferReasons: [
      { code: 'leaving', label: 'Leaving the university' },
      { code: 'planned_handover', label: 'Planned handover' },
    ],
    appeals: {
      limits: { messageMin: 10, messageMax: 500, windowDays: 14 },
      statuses: [
        { value: 'pending', label: 'Waiting for a review' },
        { value: 'upheld', label: 'Hide upheld' },
        { value: 'overturned', label: 'Overturned' },
      ],
      overturnReasons: [
        { code: 'hidden_by_mistake', label: 'Hidden by mistake' },
        { code: 'new_information', label: 'New information came to light' },
      ],
      upholdReasons: [
        { code: 'rule_broken', label: 'The rule was broken' },
        { code: 'nothing_new', label: 'Nothing new in your message' },
      ],
    },
    limits: { noteMin: 10, noteMax: 500 },
  },
}

const ali = { id: 'ali-1', displayName: 'Ali Raza', accountStatus: 'active' }

export function makeCaseRow(over: Partial<ReportCaseRow> = {}): ReportCaseRow {
  return {
    reportId: 'report-2',
    targetType: 'listing',
    target: {
      type: 'listing',
      id: 'listing-1',
      title: 'SQL notes',
      status: 'active',
      hiddenByModerator: false,
      owner: ali,
    },
    reportCount: 2,
    reasons: [{ code: 'money', label: 'Asking for money', count: 2 }],
    firstReportedAt: '2026-11-09T10:00:00.000Z',
    lastReportedAt: '2026-11-10T10:00:00.000Z',
    ...over,
  }
}

export function makeCase(over: Partial<ReportCase> = {}): ReportCase {
  return {
    reportId: 'report-2',
    targetType: 'listing',
    target: {
      type: 'listing',
      id: 'listing-1',
      title: 'SQL notes',
      status: 'active',
      hiddenByModerator: false,
      owner: ali,
      description: 'My notes for Rs 500 each.',
      category: 'Databases',
      listingType: 'digital_resource',
      createdAt: '2026-11-08T10:00:00.000Z',
    },
    status: 'open',
    openReportCount: 2,
    reports: [
      {
        id: 'report-1',
        reason: 'money',
        reasonLabel: 'Asking for money',
        details: 'Asked me for Rs 500 before handing it over.',
        status: 'open',
        statusLabel: 'Open',
        exchangeId: null,
        createdAt: '2026-11-09T10:00:00.000Z',
        closedAt: null,
      },
      {
        id: 'report-2',
        reason: 'money',
        reasonLabel: 'Asking for money',
        details: null,
        status: 'open',
        statusLabel: 'Open',
        exchangeId: null,
        createdAt: '2026-11-10T10:00:00.000Z',
        closedAt: null,
      },
    ],
    exchanges: [],
    history: [],
    viewerCan: { dismiss: true, hide: true, suspend: false, restore: false },
    ...over,
  }
}

// One appeal as staff see it (fictional people).
export function makeAppeal(over: Partial<AppealRow> = {}): AppealRow {
  return {
    id: 'appeal-1',
    status: 'pending',
    statusLabel: 'Waiting for a review',
    message: 'These are my own handwritten notes, not a scan of the book.',
    createdAt: '2026-11-11T10:00:00.000Z',
    decidedAt: null,
    decidedReasonLabel: null,
    decidedBy: null,
    target: { type: 'listing', id: 'listing-1', title: 'SQL notes' },
    owner: { id: 'ali-1', displayName: 'Ali Raza' },
    hide: {
      actionId: 'hide-1',
      reasonLabel: 'Pirated or copyrighted material',
      note: 'Looked like a scanned textbook.',
      hiddenAt: '2026-11-10T10:00:00.000Z',
      by: { id: 'mod-2', displayName: 'Mona Mod' },
    },
    reportId: 'report-1',
    appealableUntil: '2026-11-24T10:00:00.000Z',
    viewerCan: { decide: true },
    decideBlockedReason: null,
    ...over,
  }
}
