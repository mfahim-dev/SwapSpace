import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { getAuthConfig } from '../api/authConfig'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { RequireSignedIn } from './RequireSignedIn'

vi.mock('../api/authConfig', () => ({
  getAuthConfig: vi.fn(() => Promise.resolve({ allowedEmailDomains: ['cuiatd.edu.pk'], supportEmail: null })),
}))

const page = <RequireSignedIn>{(profile) => <p>Private page for {profile.email}</p>}</RequireSignedIn>

describe('RequireSignedIn', () => {
  it('sends signed-out visitors to log in, remembering where they were going', () => {
    renderWithAuth(page, { path: '/profile' })
    expect(screen.getByTestId('location')).toHaveTextContent('/login?next=%2Fprofile')
  })

  it('shows the page once the account is ready', () => {
    renderWithAuth(page, { session: SIGNED_IN, account: { status: 'ready', profile: SARA } })
    expect(screen.getByText(`Private page for ${SARA.email}`)).toBeInTheDocument()
  })

  it('shows a loading state while the account loads', () => {
    renderWithAuth(page, { session: SIGNED_IN, account: { status: 'loading' } })
    expect(screen.getByRole('status')).toHaveTextContent('Loading your account…')
  })

  it('shows a suspended account screen with a way to log out', async () => {
    const { auth } = renderWithAuth(page, {
      session: SIGNED_IN,
      account: { status: 'blocked', code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' },
    })

    expect(screen.getByRole('heading', { name: 'You can\u2019t use SwapSpace right now' })).toBeInTheDocument()
    expect(screen.getByText('Your account is suspended.')).toBeInTheDocument() // the API's message
    expect(screen.queryByText(/Private page/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(auth.signOut).toHaveBeenCalled()
  })

  it('offers to email the support address when the API has one (to ask for a review)', async () => {
    vi.mocked(getAuthConfig).mockResolvedValueOnce({
      allowedEmailDomains: ['cuiatd.edu.pk'],
      supportEmail: 'help@example.test',
    })
    renderWithAuth(page, {
      session: SIGNED_IN,
      account: { status: 'blocked', code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended.' },
    })
    const link = await screen.findByRole('link', { name: /Email help@example.test/ })
    expect(link.getAttribute('href')).toMatch(/^mailto:help@example\.test\?subject=/)
  })

  it('explains the campus-email rule to outsiders', () => {
    renderWithAuth(page, {
      session: { status: 'signedIn', userId: 'x', email: 'someone@gmail.com' },
      account: {
        status: 'blocked',
        code: 'EMAIL_DOMAIN_NOT_ALLOWED',
        message: 'SwapSpace is only open to university email addresses',
      },
    })
    expect(screen.getByRole('heading', { name: 'Campus email required' })).toBeInTheDocument()
    expect(screen.getByText('someone@gmail.com')).toBeInTheDocument()
  })

  it('offers a retry when the account could not be loaded', async () => {
    const { auth } = renderWithAuth(page, {
      session: SIGNED_IN,
      account: { status: 'error', message: "Can't reach the SwapSpace server." },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(auth.reloadAccount).toHaveBeenCalled()
  })
})
