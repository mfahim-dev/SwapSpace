import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { displayEmail } from '../lib/displayEmail'
import { setSearchShortcutEnabled, useSearchShortcutEnabled } from '../lib/searchShortcut'
import { openWelcomeTour } from '../lib/welcomeTour'
import { Icon } from '../components/ui/Icon'
import { Avatar } from '../components/ui/Avatar'

// The account menu behind the avatar: profile, staff areas, the tour, the "/" switch and log
// out. The light/dark switch sits in the header itself, next to the avatar (user request
// 2026-11-16), so it is one click away on every screen.
//
// It follows the WAI-ARIA menu-button pattern: the avatar is a button with
// aria-haspopup/aria-expanded; the popup is a role="menu" of role="menuitem"s. Keyboard:
// Enter/Space/↓ open (focus first item), ↑/↓ move, Esc closes and returns focus to the
// avatar, Tab or a click outside closes it.
interface UserMenuProps {
  name: string
  email: string
  initials: string
  photoUrl?: string | null // your approved photo (GET /me)
  canModerate?: boolean // from GET /me viewerCan.moderate
  canAdminister?: boolean // from GET /me viewerCan.administer
  onSignOut: () => void
}

export function UserMenu({
  name,
  email,
  initials,
  photoUrl,
  canModerate = false,
  canAdminister = false,
  onSignOut,
}: UserMenuProps) {
  const [open, setOpen] = useState(false)
  const searchShortcut = useSearchShortcutEnabled()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const items = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]') ?? [])

  // Focus the first item when the menu opens.
  useEffect(() => {
    if (open) items()[0]?.focus()
  }, [open])

  // Close on a click anywhere outside.
  useEffect(() => {
    if (!open) return
    const onDocClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  function close(returnFocus = true) {
    setOpen(false)
    if (returnFocus) buttonRef.current?.focus()
  }

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const all = items()
    const index = all.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      all[(index + 1) % all.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      all[(index - 1 + all.length) % all.length]?.focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      all[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      all[all.length - 1]?.focus()
    } else if (event.key === 'Tab') {
      setOpen(false) // let focus leave naturally
    }
  }

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setOpen(true)
    }
  }

  return (
    <div className="user-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="avatar-button"
        aria-haspopup="menu"
        aria-expanded={open}
        // The initials you can see are part of the name (WCAG 2.5.3 "Label in Name"), so someone
        // using voice control can say "click SK" and a screen reader matches what's on screen.
        aria-label={photoUrl ? 'Your account' : `Your account, ${initials}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onButtonKey}
      >
        {/* The initials are passed ready-made; the photo replaces them once approved. */}
        <Avatar name={name} text={initials} photoUrl={photoUrl} />
        <Icon name="chevronDown" size={16} className="avatar-button__chevron" />
      </button>

      {open && (
        <div ref={menuRef} className="user-menu__popup" role="menu" aria-label="Account" onKeyDown={onMenuKey}>
          <div className="user-menu__head">
            <p className="user-menu__name">{name}</p>
            <p className="user-menu__email">{displayEmail(email)}</p>
          </div>
          <div className="user-menu__group">
            <Link to="/profile" role="menuitem" className="user-menu__item" onClick={() => close(false)}>
              <Icon name="user" size={18} />
              Your profile
            </Link>
            {canModerate && (
              <Link to="/moderation" role="menuitem" className="user-menu__item" onClick={() => close(false)}>
                <Icon name="shield" size={18} />
                Moderation
              </Link>
            )}
            {canAdminister && (
              <Link to="/admin/users" role="menuitem" className="user-menu__item" onClick={() => close(false)}>
                <Icon name="lock" size={18} />
                Admin
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              className="user-menu__item"
              onClick={() => {
                close(false)
                openWelcomeTour()
              }}
            >
              <Icon name="lightbulb" size={18} />
              Take the tour
            </button>
            {/* WCAG 2.1.4: a single-key shortcut ("/" on Browse) must be possible to turn off. */}
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={searchShortcut}
              aria-label="Search with / shortcut"
              className="user-menu__item"
              onClick={() => setSearchShortcutEnabled(!searchShortcut)}
            >
              <Icon name="search" size={18} />
              <span className="user-menu__label">
                Search with <kbd className="user-menu__kbd">/</kbd>
              </span>
              {/* A switch, not "On/Off" text: aria-checked tells screen readers the state. */}
              <span className="switch" aria-hidden="true">
                <span className="switch__knob" />
              </span>
            </button>
          </div>
          <div className="user-menu__group">
            <button
              type="button"
              role="menuitem"
              className="user-menu__item user-menu__item--danger"
              onClick={() => {
                close(false)
                onSignOut()
              }}
            >
              <Icon name="logout" size={18} />
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
