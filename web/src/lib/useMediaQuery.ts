import { useSyncExternalStore } from 'react'

// True while a CSS media query matches (e.g. '(max-width: 47.99rem)'), updated when the window
// changes. Where matchMedia doesn't exist (tests, old browsers) it answers false, so the
// desktop layout is the default.
// Phones (under 768px): the signed-in app gets a bottom tab bar, compact cards and a short
// footer there (DESIGN.md §14, 2026-11-18). Same edge as the CSS rules that use 47.99rem.
export const PHONE_QUERY = '(max-width: 47.99rem)'

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = typeof window !== 'undefined' ? window.matchMedia?.(query) : undefined
      list?.addEventListener('change', onChange)
      return () => list?.removeEventListener('change', onChange)
    },
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  )
}
