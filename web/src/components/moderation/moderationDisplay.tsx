import type { ReportTargetType } from '../../api/reports'
import type { TargetSummary } from '../../api/moderation'
import type { IconName } from '../ui/Icon'

// Small display helpers shared by the queue and the case page.

export const TARGET_WORDS: Record<ReportTargetType, { label: string; icon: IconName }> = {
  listing: { label: 'Listing', icon: 'tag' },
  need: { label: 'Need', icon: 'search' },
  user: { label: 'Person', icon: 'user' },
}

// "SQL notes" for a post; the person's name for a person.
export function targetName(target: TargetSummary): string {
  return target.title ?? target.owner.displayName ?? 'SwapSpace member'
}

// The state other students are in with this target right now, if it isn't the normal one.
export function targetStateBadge(
  target: TargetSummary,
): { label: string; tone: 'warning' | 'danger' | 'neutral' } | null {
  if (target.hiddenByModerator) return { label: 'Hidden by a moderator', tone: 'warning' }
  if (target.owner.accountStatus === 'suspended') return { label: 'Account suspended', tone: 'danger' }
  if (target.type === 'listing' && target.status === 'archived') return { label: 'Archived by owner', tone: 'neutral' }
  if (target.type === 'need' && target.status === 'closed') return { label: 'Closed by owner', tone: 'neutral' }
  return null
}

// Where staff can open the post itself (they may see archived / closed ones).
export function targetHref(target: TargetSummary): string | null {
  if (target.type === 'listing') return `/listings/${target.id}`
  if (target.type === 'need') return `/needs/${target.id}`
  return null
}
