import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_VERSION, RELEASE_STAGE } from '../config'
import { renderWithAuth, SIGNED_IN } from '../test/renderWithAuth'
import { stubPhoneScreen } from '../test/phoneScreen'
import { SiteFooter } from './SiteFooter'

describe('SiteFooter', () => {
  it('has Help and Trust and safety columns with links to real pages, plus the safety line', () => {
    renderWithAuth(<SiteFooter />)

    const help = screen.getByRole('navigation', { name: 'Help' })
    expect(within(help).getByRole('link', { name: 'How an exchange works' })).toHaveAttribute('href', '/help')
    expect(within(help).queryByRole('link', { name: 'System status' })).not.toBeInTheDocument()
    expect(within(help).getByRole('link', { name: 'Give feedback (Google Form)' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/docs\.google\.com\/forms\//),
    )
    const trust = screen.getByRole('navigation', { name: 'Trust and safety' })
    expect(within(trust).getByRole('link', { name: 'How to report' })).toHaveAttribute('href', '/help#report-heading')
    expect(within(trust).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByText(/a signal, not a safety guarantee/)).toBeInTheDocument()
  })

  it('links to landing sections only for visitors who can see the landing page', () => {
    renderWithAuth(<SiteFooter />, { session: SIGNED_IN })

    expect(screen.queryByRole('link', { name: 'How it works' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Our promises' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Meeting safely' })).toBeInTheDocument()
  })

  afterEach(() => vi.unstubAllGlobals())

  const expectedVersion = RELEASE_STAGE ? `${RELEASE_STAGE} · v${APP_VERSION}` : `v${APP_VERSION}`
  const versionTag = (el: Element | null) =>
    el?.className === 'site-footer__version' && el.textContent === expectedVersion

  it('shows the version from package.json without a Beta label after v1 release', () => {
    renderWithAuth(<SiteFooter />)

    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
    expect(RELEASE_STAGE).toBe('')
    expect(screen.getByText((_, el) => versionTag(el))).toBeInTheDocument()
  })

  it('shows the version in the short phone footer too', () => {
    stubPhoneScreen()
    renderWithAuth(<SiteFooter />, { session: SIGNED_IN })

    expect(screen.queryByRole('navigation', { name: 'Trust and safety' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByText((_, el) => versionTag(el))).toBeInTheDocument()
  })
})
