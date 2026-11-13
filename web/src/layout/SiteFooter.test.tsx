import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithAuth, SIGNED_IN } from '../test/renderWithAuth'
import { SiteFooter } from './SiteFooter'

describe('SiteFooter', () => {
  it('has Help and Trust and safety columns with links to real pages, plus the safety line', () => {
    renderWithAuth(<SiteFooter />)

    const help = screen.getByRole('navigation', { name: 'Help' })
    expect(within(help).getByRole('link', { name: 'How an exchange works' })).toHaveAttribute('href', '/help')
    expect(within(help).getByRole('link', { name: 'System status' })).toHaveAttribute('href', '/status')
    const trust = screen.getByRole('navigation', { name: 'Trust and safety' })
    expect(within(trust).getByRole('link', { name: 'How to report' })).toHaveAttribute('href', '/help#report-heading')
    expect(screen.getByText(/a signal, not a safety guarantee/)).toBeInTheDocument()
  })

  it('links to landing sections only for visitors who can see the landing page', () => {
    renderWithAuth(<SiteFooter />, { session: SIGNED_IN })

    expect(screen.queryByRole('link', { name: 'How it works' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Our promises' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Meeting safely' })).toBeInTheDocument()
  })
})
