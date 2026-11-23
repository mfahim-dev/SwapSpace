import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getExchangeSummary } from '../api/exchanges'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { stubPhoneScreen } from '../test/phoneScreen'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { TabBar } from './TabBar'

vi.mock('../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/exchanges')>()),
  getExchangeSummary: vi.fn(),
}))

afterEach(() => vi.unstubAllGlobals())

const signedIn = { session: SIGNED_IN, account: { status: 'ready' as const, profile: SARA } }

describe('phones: bottom tab bar', () => {
  it('has the five main links in the header order, Post in the middle', () => {
    vi.mocked(getExchangeSummary).mockResolvedValue({
      needsAction: { total: 0, received: 0, sent: 0 },
      items: [],
      counts: { received: {}, sent: {} },
    })
    renderWithAuth(<TabBar />, { ...signedIn, path: '/listings', route: '/listings' })

    const nav = screen.getByRole('navigation', { name: 'Main' })
    const names = within(nav)
      .getAllByRole('link')
      .map((link) => link.getAttribute('aria-label') ?? link.textContent)
    expect(names).toEqual(['Home', 'Browse listings and needs', 'Post a listing or need', 'Exchanges', 'My posts'])
    expect(within(nav).getByRole('link', { name: 'Browse listings and needs' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('shows how many exchanges wait for you, also to screen readers', async () => {
    vi.mocked(getExchangeSummary).mockResolvedValue({
      needsAction: { total: 3, received: 2, sent: 1 },
      items: [],
      counts: { received: {}, sent: {} },
    })
    renderWithAuth(<TabBar />, signedIn)

    expect(await screen.findByRole('link', { name: 'Exchanges, 3 waiting for you' })).toHaveAttribute(
      'href',
      '/exchanges',
    )
  })
})

describe('phones: header and footer', () => {
  it('leaves the links and Post to the tab bar, keeping light/dark and the account menu', () => {
    stubPhoneScreen()
    renderWithAuth(<SiteHeader />, signedIn)

    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Post a listing or need' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Switch to (dark|light) theme$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Your account' })).toBeInTheDocument()
  })

  it('shows a short footer to signed-in students, still with the safety line', () => {
    stubPhoneScreen()
    renderWithAuth(<SiteFooter />, { session: SIGNED_IN })

    const links = within(screen.getByRole('navigation', { name: 'Help and safety' })).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual([
      'How an exchange works',
      'Meeting safely',
      'How to report',
      'Privacy',
      'Give feedback (Google Form)',
    ])
    expect(screen.getByText(/a signal, not a safety guarantee/)).toBeInTheDocument()
  })

  it('keeps the full footer for visitors (the landing page)', () => {
    stubPhoneScreen()
    renderWithAuth(<SiteFooter />)
    expect(screen.getByRole('navigation', { name: 'Trust and safety' })).toBeInTheDocument()
  })
})
