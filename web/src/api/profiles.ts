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
  photo?: PhotoOptions
}

// The rules the upload form shows and the limits the API holds it to.
export interface PhotoOptions {
  rules: string[]
  confirmation: string
  maxBytes: number
  minSide: number
  outputSize: number
  types: string[]
  rejectReasons: Option[]
  statusLabels: Record<string, string>
  reviewRequired?: boolean // true = a new photo waits for a moderator before others see it
}

// GET /me's photo part (docs/openapi.yaml MyPhoto).
export interface MyPhoto {
  url: string | null
  visibility: 'everyone' | 'partners'
  pending: { url: string | null; submittedAt: string } | null
  decision: { status: 'rejected' | 'removed'; statusLabel: string; reasonLabel: string | null; at: string } | null
  configured: boolean
}

// POST /me/photo: the cropped image itself as the body.
export function uploadPhoto(file: Blob, visibility: 'everyone' | 'partners'): Promise<MyPhoto> {
  const query = new URLSearchParams({ visibility, confirmed: 'true' })
  return apiFetch(`/api/v1/me/photo?${query}`, { method: 'POST', file, auth: true })
}

export function deletePhoto(): Promise<MyPhoto> {
  return apiFetch('/api/v1/me/photo', { method: 'DELETE', auth: true })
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
  photoUrl: string | null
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
