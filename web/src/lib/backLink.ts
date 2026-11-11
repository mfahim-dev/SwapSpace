// Where the "Back" link on a listing page goes, from the `from` path the previous page passed
// in the link state. Only known in-app places are accepted (never another site), each with
// words that say where you'll land.
export interface BackLink {
  to: string
  label: string
}

export function backLinkFrom(from: unknown): BackLink | null {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return null
  if (from.startsWith('/listings')) return { to: from, label: 'Back to results' }
  if (from.startsWith('/suggestions') || from.startsWith('/needs/')) return { to: from, label: 'Back to suggestions' }
  if (from === '/') return { to: from, label: 'Back to Home' }
  return null
}
