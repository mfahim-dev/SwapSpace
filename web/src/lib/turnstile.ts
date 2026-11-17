// Cloudflare Turnstile's browser API: loads the script once and describes what we use.
// The <Captcha> component (components/auth/Captcha.tsx) is the only caller.

export interface TurnstileOptions {
  sitekey: string
  action?: string
  theme?: 'light' | 'dark' | 'auto'
  size?: 'normal' | 'flexible' | 'compact'
  appearance?: 'always' | 'execute' | 'interaction-only'
  callback?: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
}

export interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string
  reset(widgetId: string): void
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
// How long a submit waits for the check before saying it failed.
export const WAIT_MS = 20_000

let scriptPromise: Promise<TurnstileApi> | null = null

// Loads Cloudflare's script once per visit, only on the pages that need it.
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = TURNSTILE_SCRIPT
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')))
    script.onerror = () => {
      scriptPromise = null // let a later visit try again
      script.remove()
      reject(new Error('turnstile'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

export class CaptchaError extends Error {
  constructor() {
    super(
      'We couldn’t run the security check. Check your connection, allow challenges.cloudflare.com if you use a blocker, then try again.',
    )
  }
}
