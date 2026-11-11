import type { IconName } from '../ui/Icon'

// Presentation only: which picture goes with which listing type, and badge colours for
// statuses. Meaning and labels come from the API; an unknown type just gets a tag icon.
const TYPE_ICONS: Record<string, IconName> = {
  physical_resource: 'box',
  digital_resource: 'file',
  skill: 'lightbulb',
}

export function typeIcon(type: string): IconName {
  return TYPE_ICONS[type] ?? 'tag'
}

// The card media panel's fallback surface (DESIGN.md §6): skills never have a photo and use
// the primary-soft surface; items use the muted surface until the owner adds a photo. Two
// existing surfaces, not a colour per type (the type pill names the type).
export function mediaSurface(type: string): 'soft' | 'muted' {
  return type === 'skill' ? 'soft' : 'muted'
}

// Status names shown the same way on every screen (HCI: consistency).
const STATUS_BADGES: Record<string, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'success' },
  archived: { label: 'Archived', tone: 'neutral' },
  open: { label: 'Open', tone: 'success' }, // needs
  closed: { label: 'Closed', tone: 'neutral' }, // needs
}

export function statusBadge(status: string): { label: string; tone: string } {
  return STATUS_BADGES[status] ?? { label: status, tone: 'neutral' }
}
