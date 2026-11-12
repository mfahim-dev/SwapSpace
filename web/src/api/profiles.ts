import type { Campus } from './campuses'
import { apiFetch } from './client'

// Profile details (docs/openapi.yaml: Programme, PublicProfile, /profile-options).
// Values and labels always come from the API; the website never hard-codes them.

export interface Programme {
  id: string
  code: string // as in registration numbers: SP24-BCS-084
  name: string
}

export interface Option {
  value: string
  label: string
}

export interface VisibilityOption extends Option {
  description: string
}

export type Visibility = 'everyone' | 'partners' | 'only_me'
export type DetailField = 'programme' | 'semester' | 'languages' | 'gender'

export interface ProfileOptions {
  semesters: Option[]
  languages: Option[]
  genders: Option[]
  visibilities: VisibilityOption[]
  detailFields: DetailField[]
  defaultVisibility: Record<DetailField, Visibility>
  photoVisibilities: VisibilityOption[]
  limits: { headlineMax: number; bioMax: number; languagesMax: number }
}

export function getProfileOptions(): Promise<ProfileOptions> {
  return apiFetch('/api/v1/profile-options')
}

export function getProgrammes(): Promise<{ items: Programme[] }> {
  return apiFetch('/api/v1/programmes')
}

// Another student's profile, already filtered by their choices: a detail you may not see
// is null (or []), the same as one they never gave.
export interface PublicProfile {
  id: string
  displayName: string
  headline: string | null
  bio: string | null
  campus: Campus | null
  details: {
    programme: Programme | null
    semester: Option | null
    languages: Option[]
    gender: Option | null
  }
  visibility: Record<DetailField, Visibility> | null // only on your own profile
  youExchanged: boolean
  memberSince: string
  activeListings: number
  openNeeds: number
  viewerCan: { report: boolean; edit: boolean }
}

export function getProfile(id: string): Promise<PublicProfile> {
  return apiFetch(`/api/v1/profiles/${encodeURIComponent(id)}`, { auth: true })
}

// Labels for the profile page: "Everyone on campus", "Semester 6", …
export function labelOf(options: Option[], value: string | null | undefined): string | null {
  if (!value) return null
  return options.find((o) => o.value === value)?.label ?? null
}
