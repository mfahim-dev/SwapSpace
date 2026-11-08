import type { IconName } from '../ui/Icon'

// Presentation only: which picture goes with which listing type, and badge colours for
// statuses. Meaning and labels come from the API; an unknown type just gets a tag icon.
const TYPE_ICONS: Record<string, IconName> = {
  physical_resource: 'calculator',
  digital_resource: 'file',
  skill: 'sparkles',
}

export function typeIcon(type: string): IconName {
  return TYPE_ICONS[type] ?? 'tag'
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
