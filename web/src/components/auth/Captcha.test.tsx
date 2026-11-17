import { render, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeOptions {
  callback: (token: string) => void
  'error-callback': (code: string) => void
  action: string
}

let options: FakeOptions | null
const api = {
  render: vi.fn((_el: HTMLElement, opts: FakeOptions) => {
    options = opts
    return 'widget-1'
  }),
  reset: vi.fn(),
  remove: vi.fn(),
}

async function loadCaptcha(siteKey: string | undefined) {
  vi.resetModules()
  vi.doMock('../../config', () => ({ TURNSTILE_SITE_KEY: siteKey }))
  return import('./Captcha')
}

beforeEach(() => {
  options = null
  window.turnstile = api as unknown as Window['turnstile']
})

afterEach(() => {
  vi.doUnmock('../../config')
  delete window.turnstile
})

describe('Captcha (Turnstile)', () => {
  it('is off without a site key: draws nothing, no token', async () => {
    const { Captcha } = await loadCaptcha(undefined)
    const ref = createRef<import('./Captcha').CaptchaHandle>()
    const { container } = render(<Captcha ref={ref} action="login" />)
    expect(container).toBeEmptyDOMElement()
    await expect(ref.current!.getToken()).resolves.toBeUndefined()
    expect(api.render).not.toHaveBeenCalled()
  })

  it('waits for the check, hands over the token once, then resets', async () => {
    const { Captcha } = await loadCaptcha('site-key')
    const ref = createRef<import('./Captcha').CaptchaHandle>()
    render(<Captcha ref={ref} action="signup" />)
    await waitFor(() => expect(options).not.toBeNull())
    expect(options!.action).toBe('signup')

    const pending = ref.current!.getToken()
    options!.callback('token-abc')
    await expect(pending).resolves.toBe('token-abc')

    ref.current!.reset()
    expect(api.reset).toHaveBeenCalledWith('widget-1')
  })

  it('explains what to do when the check fails', async () => {
    const { Captcha } = await loadCaptcha('site-key')
    const { CaptchaError } = await import('../../lib/turnstile')
    const ref = createRef<import('./Captcha').CaptchaHandle>()
    render(<Captcha ref={ref} action="login" />)
    await waitFor(() => expect(options).not.toBeNull())

    const pending = ref.current!.getToken()
    options!['error-callback']('110200')
    const error = await pending.catch((e: unknown) => e)
    expect(error).toBeInstanceOf(CaptchaError)
    expect((error as InstanceType<typeof CaptchaError>).code).toBe('110200')
    expect((error as Error).message).toContain('Cloudflare error 110200')
  })

  it('removes the widget when the page closes', async () => {
    const { Captcha } = await loadCaptcha('site-key')
    const { unmount } = render(<Captcha action="login" />)
    await waitFor(() => expect(options).not.toBeNull())
    unmount()
    expect(api.remove).toHaveBeenCalledWith('widget-1')
  })
})
