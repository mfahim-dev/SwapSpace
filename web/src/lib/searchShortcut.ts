import { useEffect, useSyncExternalStore, type RefObject } from 'react'

// The "/" search shortcut on Browse (DESIGN.md §5). It's a single-character shortcut, so
// WCAG 2.1.4 requires a way to turn it off: "Keyboard shortcut for search" in the account
// menu, on by default, remembered in this browser like the theme.

const STORAGE_KEY = 'swapspace-search-shortcut'
const CHANGE_EVENT = 'swapspace:search-shortcut'

export function searchShortcutEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true // storage blocked: the default (on)
  }
}

export function setSearchShortcutEnabled(on: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    /* not saved; still changes for this page view below */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange) // another tab changed it
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

// The current setting, updated everywhere at once when the menu switch changes it.
export function useSearchShortcutEnabled(): boolean {
  return useSyncExternalStore(subscribe, searchShortcutEnabled, () => true)
}

// Where "/" must type a slash instead: text fields, selects and anything editable.
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target instanceof HTMLInputElement) {
    // Buttons, checkboxes and radios don't take text.
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(target.type)
  }
  return target.getAttribute('role') === 'combobox' || target.getAttribute('role') === 'textbox'
}

// Pressing "/" (no Ctrl/Cmd/Alt) anywhere on the page focuses `ref`, unless you're typing.
export function useSlashFocuses(ref: RefObject<HTMLInputElement | null>, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault() // don't type the "/" into the field we're about to focus
      ref.current?.focus()
      ref.current?.select()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [ref, enabled])
}
