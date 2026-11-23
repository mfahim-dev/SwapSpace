import type { Campus } from './campuses'
import { apiFetch } from './client'
import type { DetailField, MyPhoto, Visibility } from './profiles'

// Same shape as MyProfile in docs/openapi.yaml. Role and status values come from the API;
// the website only displays them.
export interface MyProfile {
  id: string
  email: string
  displayName: string | null
  bio: string | null
  // Private, only for prefilling the contact form (null = nothing saved).
  savedContacts?: {
    whatsapp: { number: string; display: string } | null
    instagram: { handle: string; display: string } | null
  }
  // Optional. Gives "You're both at Dhamtour" on suggestions.
  campus?: Campus | null
  // Optional details (codes; labels come from /profile-options).
  headline?: string | null
  programme?: string | null // typed by the student
  semester?: string | null
  languages?: string[]
  gender?: string | null
  visibility?: Record<DetailField, Visibility>
  // For fields that are still empty: the semester from the registration number, the
  // programme from what classmates with the same code typed.
  suggested?: { programme: string | null; semester: string | null }
  photo?: MyPhoto
  // Exchange emails ("you have a new request"...) on or off.
  emailNotifications?: boolean
  role: string
  accountStatus: string
  // Which staff areas to show (the API checks again on every staff route).
  viewerCan?: { moderate: boolean; administer: boolean; manageAdmins?: boolean }
  isSuperAdmin?: boolean
  // Set while the account waits to be deleted (docs/account-deletion.md): only "Keep my
  // account" works until then.
  deletion?: { requestedAt: string; dueAt: string } | null
  createdAt: string
  updatedAt: string
}

export function getMe(): Promise<MyProfile> {
  return apiFetch<MyProfile>('/api/v1/me', { auth: true })
}

// Fields a user may change about themselves (see UpdateMyProfile in docs/openapi.yaml).
export interface UpdateMyProfileInput {
  displayName?: string
  bio?: string | null
  campusId?: string // required for a complete profile; can be changed, not cleared
  headline?: string | null
  programme?: string | null // "" or null clears it
  emailNotifications?: boolean
  semester?: string | null
  languages?: string[]
  gender?: string | null
  visibility?: Partial<Record<DetailField, Visibility>>
  photoVisibility?: 'everyone' | 'partners'
}

// One problem from a 400 VALIDATION_ERROR: { field: "displayName", message: "..." }
export interface ValidationIssue {
  field: string | null
  message: string
}

export function updateMe(input: UpdateMyProfileInput): Promise<MyProfile> {
  return apiFetch<MyProfile>('/api/v1/me', { method: 'PATCH', body: input, auth: true })
}

// Reads details.issues from a VALIDATION_ERROR, ignoring anything malformed.
export function validationIssues(details: unknown): ValidationIssue[] {
  const issues = (details as { issues?: unknown } | null)?.issues
  if (!Array.isArray(issues)) return []
  return issues.filter(
    (i): i is ValidationIssue =>
      typeof i === 'object' && i !== null && typeof (i as ValidationIssue).message === 'string',
  )
}
