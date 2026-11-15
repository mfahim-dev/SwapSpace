export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'swapspace-theme'

// The theme currently on <html data-theme="..."> (set first by the script in index.html).
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

// Switches theme and remembers the choice for next time. Storage can fail
// (private browsing, blocked cookies): the switch still works for this visit.
// The switch is instant (user feedback 2026-11-15): transitions are off for one frame, so
// nothing fades on its own. The browser's own toolbar colour follows the page.
export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.classList.add('theme-switching')
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#050608' : '#ffffff')
  void root.offsetWidth // apply the new colours now, while transitions are still off
  requestAnimationFrame(() => root.classList.remove('theme-switching'))
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    /* not saved, that's fine */
  }
}
