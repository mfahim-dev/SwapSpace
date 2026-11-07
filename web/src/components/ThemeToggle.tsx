import { useState } from 'react'
import { applyTheme, currentTheme, type Theme } from '../lib/theme'
import { Icon } from './ui/Icon'

// Light/dark switch. The label says what will HAPPEN ("Switch to dark theme"),
// which is clearer for screen-reader users than a bare on/off state.
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'

  return (
    <button
      type="button"
      className="icon-button"
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      onClick={() => {
        applyTheme(next)
        setTheme(next)
      }}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
    </button>
  )
}
