import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { SiteHeader } from './SiteHeader'

describe('SiteHeader', () => {
  it('shows Browse, My listings and Post a listing to signed-in students', () => {
    renderWithAuth(<SiteHeader />, { session: SIGNED_IN, account: { status: 'ready', profile: SARA } })

    expect(screen.getByRole('link', { name: 'Browse listings' })).toHaveAttribute('href', '/listings')
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveAttribute('href', '/me/listings')
    expect(screen.getByRole('link', { name: 'Post a listing' })).toHaveAttribute('href', '/listings/new')
  })

  it('marks the current page for screen readers', () => {
    renderWithAuth(<SiteHeader />, {
      path: '/listings',
      session: SIGNED_IN,
      account: { status: 'ready', profile: SARA },
    })

    expect(screen.getByRole('link', { name: 'Browse listings' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Post a listing' })).not.toHaveAttribute('aria-current')
  })

  it('shows only log in / sign up to signed-out visitors', () => {
    renderWithAuth(<SiteHeader />, { session: { status: 'signedOut' } })

    expect(screen.queryByRole('link', { name: 'Browse listings' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign up' })).toBeInTheDocument()
  })
})
