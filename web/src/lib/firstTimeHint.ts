import { useState } from 'react'

// First-time hints (DESIGN.md §7.13): one dismissible inline note per screen, shown until the
// student closes it, then remembered in this browser. Never a tour, modal or coach marks.
const PREFIX = 'swapspace-hint-'

function wasDismissed(key: string): boolean {
  try {
    return localStorage.getItem(PREFIX + key) === 'dismissed'
  } catch {
    return false // storage blocked: show it (it can still be closed for this visit)
  }
}

export function useFirstTimeHint(key: string): [show: boolean, dismiss: () => void] {
  const [show, setShow] = useState(() => !wasDismissed(key))
  function dismiss() {
    setShow(false)
    try {
      localStorage.setItem(PREFIX + key, 'dismissed')
    } catch {
      /* closed for this visit only */
    }
  }
  return [show, dismiss]
}
