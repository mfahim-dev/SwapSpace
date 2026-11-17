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
  // Cloudflare passes an error code (e.g. 110200 = this website isn't on the widget's list).
  'error-callback'?: (code: string) => boolean | void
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
  // Cloudflare's error code, when it gave one (shown so a problem can be looked up).
  readonly code: string | null
  constructor(code: string | null = null) {
    super(
      `The security check didn’t finish${code ? ` (Cloudflare error ${code})` : ''}. Tick the “Verify you are human” box if it asks, or refresh the page and try again.`,
    )
    this.code = code
  }
}

export interface CaptchaAttempt {
  token?: string
  // Why there's no token (shown only if Supabase then refuses with captcha_failed).
  problem?: string
}

// Gets a token if it can. A failed check never stops the attempt: Supabase is the one that
// enforces the bot check, so the page still tries (this keeps log-in working while the check
// is switched off in Supabase, or after a hiccup in Cloudflare's widget).
export async function captchaAttempt(
  captcha: { getToken(): Promise<string | undefined> } | null | undefined,
): Promise<CaptchaAttempt> {
  try {
    return { token: await captcha?.getToken() }
  } catch (error) {
    return { problem: (error as Error).message }
  }
}

// The message to show for a failed auth call: the bot-check reason when that's what failed.
export function authFailureMessage(result: { code: string; message: string }, attempt: CaptchaAttempt): string {
  return result.code === 'captcha_failed' && attempt.problem ? attempt.problem : result.message
}
