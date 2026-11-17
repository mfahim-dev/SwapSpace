import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { TURNSTILE_SITE_KEY } from '../../config'
import { currentTheme } from '../../lib/theme'
import { CaptchaError, loadTurnstile, WAIT_MS } from '../../lib/turnstile'

// Cloudflare Turnstile: a free, privacy-friendly bot check (no picture puzzles for most people).
// Supabase Auth verifies the token we pass with sign-up / log-in / resend, so bots can't
// create accounts or guess passwords at scale.
//
// Off when VITE_TURNSTILE_SITE_KEY isn't set (local development, tests): getToken() then
// resolves to undefined and nothing is drawn. Turn on Supabase's CAPTCHA setting only AFTER
// the site with the key is deployed, or sign-in breaks (see web/README.md).

export interface CaptchaHandle {
  // A fresh one-time token (waits for the check to finish), or undefined when the check is off.
  getToken(): Promise<string | undefined>
  // Tokens work once: call after every attempt so the next one gets a new token.
  reset(): void
}

interface CaptchaProps {
  ref?: Ref<CaptchaHandle>
  // Shown in Cloudflare's dashboard, to tell sign-up and log-in traffic apart.
  action: 'signup' | 'login' | 'resend'
}

export function Captcha({ ref, action }: CaptchaProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  const token = useRef<string | null>(null)
  const failed = useRef(false)
  const errorCode = useRef<string | null>(null)
  const waiters = useRef<Array<() => void>>([])

  const wake = () => {
    for (const waiter of waiters.current.splice(0)) waiter()
  }

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return
    let gone = false
    loadTurnstile()
      .then((api) => {
        if (gone || !boxRef.current) return
        widgetId.current = api.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY!,
          action,
          theme: currentTheme(),
          size: 'flexible',
          // Always visible: a small "Verifying… Success" box. If Cloudflare wants a click
          // ("Verify you are human"), the student can see it instead of waiting on a spinner.
          appearance: 'always',
          callback: (value) => {
            token.current = value
            failed.current = false
            errorCode.current = null
            wake()
          },
          'expired-callback': () => {
            token.current = null
          },
          'error-callback': (code) => {
            failed.current = true
            errorCode.current = code || null
            wake()
            return true // handled here: no extra console noise from Cloudflare
          },
        })
      })
      .catch(() => {
        failed.current = true
        wake()
      })
    return () => {
      gone = true
      if (widgetId.current) window.turnstile?.remove(widgetId.current)
      widgetId.current = null
    }
  }, [action])

  useImperativeHandle(ref, () => ({
    async getToken() {
      if (!TURNSTILE_SITE_KEY) return undefined
      if (token.current) return token.current
      if (failed.current) {
        // Give it another go (e.g. the network was down a moment ago).
        failed.current = false
        if (widgetId.current) window.turnstile?.reset(widgetId.current)
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, WAIT_MS)
        waiters.current.push(() => {
          clearTimeout(timer)
          resolve()
        })
      })
      if (token.current) return token.current
      throw new CaptchaError(errorCode.current)
    },
    reset() {
      token.current = null
      if (widgetId.current) window.turnstile?.reset(widgetId.current)
    },
  }))

  if (!TURNSTILE_SITE_KEY) return null
  // Empty until Cloudflare needs the student to click; then the widget appears here.
  return <div ref={boxRef} className="captcha" />
}
