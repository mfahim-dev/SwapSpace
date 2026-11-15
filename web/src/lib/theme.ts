export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'swapspace-theme'

// The theme currently on <html data-theme="..."> (set first by the script in index.html).
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

// Switches theme and remembers the choice for next time. Storage can fail
// (private browsing, blocked cookies): the switch still works for this visit.
// The theme fades in one quick step (user feedback 2026-11-15): the browser's View Transitions
// API cross-fades a snapshot of the whole page, so text and backgrounds change together and
// nothing lags behind. Where it isn't supported, or under reduced motion, the switch is instant.
// Either way, per-element transitions are off for that frame so buttons and cards don't fade
// on their own. The browser's own toolbar colour follows the page.
function setTheme(theme: Theme) {
  const root = document.documentElement
  root.classList.add('theme-switching')
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#050608' : '#ffffff')
  void root.offsetWidth // apply the new colours now, while transitions are still off
  requestAnimationFrame(() => root.classList.remove('theme-switching'))
}

export function applyTheme(theme: Theme) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown }
  if (doc.startViewTransition && !reduce) doc.startViewTransition(() => setTheme(theme))
  else setTheme(theme)
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    /* not saved, that's fine */
  }
}
