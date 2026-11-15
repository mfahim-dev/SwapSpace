export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'swapspace-theme'

// The theme currently on <html data-theme="..."> (set first by the script in index.html).
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

// Switches theme and remembers the choice for next time. Storage can fail
// (private browsing, blocked cookies): the switch still works for this visit.
// Colours cross-fade for a moment (DESIGN.md §5.3, off under reduced motion via CSS), and the
// browser's own toolbar colour follows the page.
export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.classList.add('theme-anim')
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#050608' : '#ffffff')
  window.setTimeout(() => root.classList.remove('theme-anim'), 500)
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    /* not saved, that's fine */
  }
}
