import { useEffect, useState } from 'react'

// The welcome tour (components/tour/WelcomeTour.tsx): shown once per account in this browser
// after the first sign-in, and again whenever someone picks "Take the tour" in the account menu.
const PREFIX = 'swapspace-tour-seen-'
const OPEN_EVENT = 'swapspace:open-tour'

export function tourSeen(userId: string): boolean {
  try {
    return localStorage.getItem(PREFIX + userId) === 'yes'
  } catch {
    return true // storage blocked: don't show it on every page load
  }
}

export function markTourSeen(userId: string) {
  try {
    localStorage.setItem(PREFIX + userId, 'yes')
  } catch {
    /* remembered for this visit only */
  }
}

// "Take the tour" in the account menu.
export function openWelcomeTour() {
  window.dispatchEvent(new Event(OPEN_EVENT))
}

// Open = first time for this account, or asked for again.
export function useWelcomeTourOpen(userId: string | null): [open: boolean, close: () => void] {
  const [open, setOpen] = useState(() => (userId ? !tourSeen(userId) : false))
  const [forUser, setForUser] = useState(userId)
  if (forUser !== userId) {
    // A different person signed in on this browser: decide again for them.
    setForUser(userId)
    setOpen(userId ? !tourSeen(userId) : false)
  }
  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])
  function close() {
    if (userId) markTourSeen(userId)
    setOpen(false)
  }
  return [open, close]
}
