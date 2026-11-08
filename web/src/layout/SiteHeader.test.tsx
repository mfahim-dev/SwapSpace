import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { SiteHeader } from './SiteHeader'

describe('SiteHeader', () => {
  it('shows Browse, My posts and Post to signed-in students', () => {
    renderWithAuth(<SiteHeader />, {
      session: SIGNED_IN,
      account: { status: 'ready', profile: SARA },
    })

    expect(screen.getByRole('link', { name: 'Browse listings and needs' })).toHaveAttribute('href', '/listings')
    expect(screen.getByRole('link', { name: 'My posts' })).toHaveAttribute('href', '/me/listings')
    expect(screen.getByRole('link', { name: 'Post a listing or need' })).toHaveAttribute('href', '/post')
  })

  it.each([
    ['/listings', 'Browse listings and needs'],
    ['/needs', 'Browse listings and needs'],
    ['/me/needs', 'My posts'],
    ['/post', 'Post a listing or need'],
    ['/', 'Home'],
  ])('marks the current page for screen readers on %s', (path, name) => {
    renderWithAuth(<SiteHeader />, {
      path,
      session: SIGNED_IN,
      account: { status: 'ready', profile: SARA },
    })

    expect(screen.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
  })

  it('shows only log in / sign up to signed-out visitors', () => {
    renderWithAuth(<SiteHeader />, { session: { status: 'signedOut' } })

    expect(screen.queryByRole('link', { name: 'Browse listings and needs' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join with campus email' })).toHaveAttribute('href', '/signup')
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })
})
