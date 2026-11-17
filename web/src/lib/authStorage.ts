// Where the Supabase session (access + refresh token) is kept in this browser.
//
//   "Keep me signed in" ticked   -> localStorage: survives closing the browser.
//   "Keep me signed in" unticked -> sessionStorage: gone when the tab is closed, so the next
//                                   person on a shared lab computer isn't signed in as you.
//
// The choice itself is a tiny flag in localStorage (it holds no secret). Supabase calls this
// adapter instead of localStorage directly, so every token write follows the choice, including
// the automatic refreshes. Reads look in both places, so switching never loses a live session.

const REMEMBER_KEY = 'swapspace-remember-me'

type WebStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

// Storage can throw (private windows, blocked site data): treat that as "nothing stored".
function safe<T>(read: () => T, fallback: T): T {
  try {
    return read()
  } catch {
    return fallback
  }
}

export function rememberMe(): boolean {
  return safe(() => localStorage.getItem(REMEMBER_KEY) !== 'no', true)
}

// Called just before signing in, so the new session lands in the right place.
export function setRememberMe(remember: boolean): void {
  safe(() => {
    if (remember) localStorage.removeItem(REMEMBER_KEY)
    else localStorage.setItem(REMEMBER_KEY, 'no')
  }, undefined)
}

function chosen(): WebStorage {
  return rememberMe() ? localStorage : sessionStorage
}

function other(): WebStorage {
  return rememberMe() ? sessionStorage : localStorage
}

export const authStorage = {
  getItem(key: string): string | null {
    return safe(() => sessionStorage.getItem(key) ?? localStorage.getItem(key), null)
  },
  setItem(key: string, value: string): void {
    safe(() => {
      chosen().setItem(key, value)
      other().removeItem(key) // never leave a copy behind in the other place
    }, undefined)
  },
  removeItem(key: string): void {
    // Signing out clears both, whatever the choice was.
    safe(() => {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    }, undefined)
  },
}
