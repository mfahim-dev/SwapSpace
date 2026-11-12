import type { AdminCategory, AdminSpot, AdminUser, AuditItem } from '../api/admin'
import { ADMIN } from './moderationFixtures'

// Fictional accounts and reference data for the admin screens.

const nothing = { changeRole: false, makeAdmin: false, suspend: false, reinstate: false, makeSuperAdmin: false }

export function makeUser(over: Partial<AdminUser> = {}): AdminUser {
  return {
    id: 'kamal-1',
    email: 'sp24-bcs-060@cuiatd.edu.pk',
    displayName: 'Kamal Khan',
    role: 'member',
    isSuperAdmin: false,
    accountStatus: 'active',
    campus: 'Dhamtour',
    createdAt: '2026-11-07T10:00:00.000Z',
    viewerCan: { ...nothing, changeRole: true, makeAdmin: true, suspend: true },
    ...over,
  }
}

export const ME_ROW = makeUser({
  id: ADMIN.id,
  email: 'sp24-bcs-084@cuiatd.edu.pk',
  displayName: 'Muhammad Fahim',
  role: 'admin',
  isSuperAdmin: true,
  viewerCan: nothing,
})

export const NOTHING_ALLOWED = nothing

export function makeCategory(over: Partial<AdminCategory> = {}): AdminCategory {
  return {
    id: 'cat-1',
    slug: 'databases',
    name: 'Databases',
    description: 'SQL, ERDs and normalisation',
    isActive: true,
    sortOrder: 3,
    listingCount: 4,
    needCount: 1,
    ...over,
  }
}

export function makeSpot(over: Partial<AdminSpot> = {}): AdminSpot {
  return {
    id: 'spot-1',
    name: 'Library entrance (Dhamtour)',
    description: null,
    isActive: true,
    sortOrder: 0,
    meetingCount: 7,
    ...over,
  }
}

export function makeAuditItem(over: Partial<AuditItem> = {}): AuditItem {
  return {
    id: 'a1',
    action: 'change_role',
    actionLabel: 'Changed the role',
    reason: 'appointed',
    reasonLabel: 'Appointed for the pilot',
    note: 'Agreed with the department for the pilot.',
    details: { role: ['member', 'moderator'] },
    actor: { id: ADMIN.id, displayName: 'Muhammad Fahim' },
    target: { type: 'user', id: 'kamal-1', label: 'Kamal Khan' },
    createdAt: '2026-11-12T10:00:00.000Z',
    ...over,
  }
}
