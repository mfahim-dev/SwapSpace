export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'swapspace-theme'

// The theme currently on <html data-theme="..."> (set first by the script in index.html).
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

// Switches theme and remembers the choice for next time. Storage can fail
// (private browsing, blocked cookies): the switch still works for this visit.
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    /* not saved, that's fine */
  }
}
