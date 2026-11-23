import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ADMIN, MEMBER, MODERATOR } from '../test/moderationFixtures'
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

  it('puts Post, the light/dark switch and the account menu in that order, and the tour in the menu', async () => {
    renderWithAuth(<SiteHeader />, { session: SIGNED_IN, account: { status: 'ready', profile: SARA } })

    const post = screen.getByRole('link', { name: 'Post a listing or need' })
    const theme = screen.getByRole('button', { name: /^Switch to (dark|light) theme$/ })
    const account = screen.getByRole('button', { name: /^Your account/ })
    expect(post.compareDocumentPosition(theme) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(theme.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    await userEvent.click(account)
    expect(screen.getByRole('menuitem', { name: 'Take the tour' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /mode$/ })).not.toBeInTheDocument()
  })

  it('names the account button with the initials it shows (WCAG 2.5.3 Label in Name)', () => {
    const profile = { ...SARA, displayName: 'Sara Khan' }
    renderWithAuth(<SiteHeader />, { session: SIGNED_IN, account: { status: 'ready', profile } })

    const account = screen.getByRole('button', { name: /^Your account, / })
    const shown = account.querySelector('.avatar')?.textContent ?? ''
    expect(shown).not.toBe('')
    expect(account).toHaveAccessibleName(`Your account, ${shown}`)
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

  it('has an off switch for the "/" search shortcut in the account menu (WCAG 2.1.4)', async () => {
    const user = userEvent.setup()
    localStorage.clear()
    renderWithAuth(<SiteHeader />, { session: SIGNED_IN, account: { status: 'ready', profile: SARA } })

    await user.click(screen.getByRole('button', { name: /^Your account/ }))
    const toggle = screen.getByRole('menuitemcheckbox', { name: 'Search with / shortcut' })
    expect(toggle).toHaveAttribute('aria-checked', 'true') // on by default

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(localStorage.getItem('swapspace-search-shortcut')).toBe('off')
  })

  it('shows the Moderation link in the account menu only when the API says so', async () => {
    const user = userEvent.setup()
    const { unmount } = renderWithAuth(<SiteHeader />, {
      session: SIGNED_IN,
      account: { status: 'ready', profile: MODERATOR },
    })
    await user.click(screen.getByRole('button', { name: /^Your account/ }))
    expect(screen.getByRole('menuitem', { name: 'Moderation' })).toHaveAttribute('href', '/moderation')
    expect(screen.queryByRole('menuitem', { name: 'Admin' })).not.toBeInTheDocument() // moderators: no Admin link
    unmount()

    const admin = renderWithAuth(<SiteHeader />, { session: SIGNED_IN, account: { status: 'ready', profile: ADMIN } })
    await user.click(screen.getByRole('button', { name: /^Your account/ }))
    expect(screen.getByRole('menuitem', { name: 'Admin' })).toHaveAttribute('href', '/admin/users')
    admin.unmount()

    renderWithAuth(<SiteHeader />, { session: SIGNED_IN, account: { status: 'ready', profile: MEMBER } })
    await user.click(screen.getByRole('button', { name: /^Your account/ }))
    expect(screen.queryByRole('menuitem', { name: 'Moderation' })).not.toBeInTheDocument()
  })

  it('shows only log in / sign up to signed-out visitors', () => {
    renderWithAuth(<SiteHeader />, { session: { status: 'signedOut' } })

    expect(screen.queryByRole('link', { name: 'Browse listings and needs' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join with campus email' })).toHaveAttribute('href', '/signup')
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })
})
