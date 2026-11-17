import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signUp } from '../auth/authActions'
import { renderWithAuth } from '../test/renderWithAuth'
import { SignUpPage } from './SignUpPage'

vi.mock('../auth/authActions', () => ({ signUp: vi.fn() }))
const signUpMock = vi.mocked(signUp)

beforeEach(() => {
  signUpMock.mockReset()
  // GET /api/v1/auth/config
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ allowedEmailDomains: ['cuiatd.edu.pk'] }), { status: 200 })),
  )
})
afterEach(() => vi.unstubAllGlobals())

function renderSignUp() {
  return renderWithAuth(<SignUpPage />, { path: '/signup' })
}

async function fill(email: string, password: string, confirm = password) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('University email'), email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.type(screen.getByLabelText('Confirm password'), confirm)
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

describe('SignUpPage', () => {
  it('shows the allowed domain from the API as a hint', async () => {
    renderSignUp()
    expect(await screen.findByText('Use your university email, ending in @cuiatd.edu.pk.')).toBeInTheDocument()
  })

  it('stops a non-campus email before it reaches Supabase (error prevention)', async () => {
    renderSignUp()
    await screen.findByText(/ending in @cuiatd.edu.pk/)
    await fill('someone@gmail.com', 'long-enough-1')

    expect(screen.getByText(/SwapSpace is only for campus members/)).toBeInTheDocument()
    expect(screen.getByLabelText('University email')).toHaveFocus()
    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('rejects look-alike domains', async () => {
    renderSignUp()
    await screen.findByText(/ending in @cuiatd.edu.pk/)
    await fill('ali@evilcuiatd.edu.pk', 'long-enough-1')

    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('checks password length and that both passwords match', async () => {
    renderSignUp()
    await fill('sara.test@cuiatd.edu.pk', 'short', 'shorty')

    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(screen.getByText('The passwords don’t match.')).toBeInTheDocument()
    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('signs up and goes to "enter your code"', async () => {
    signUpMock.mockResolvedValue({ ok: true })
    renderSignUp()
    await screen.findByText(/ending in @cuiatd.edu.pk/)
    await fill('Sara.Test@cuiatd.edu.pk', 'long-enough-1')

    expect(signUpMock).toHaveBeenCalledWith('Sara.Test@cuiatd.edu.pk', 'long-enough-1', undefined)
    // Navigation happens after the (mocked) sign-up resolves, so wait for it instead of
    // checking straight away (that race made this test fail now and then on a busy machine).
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/signup/verify'))
  })

  it('shows Supabase errors in an alert', async () => {
    signUpMock.mockResolvedValue({ ok: false, code: 'weak_password', message: 'That password is too weak.' })
    renderSignUp()
    await fill('sara.test@cuiatd.edu.pk', 'aaaaaaaa')

    expect(await screen.findByRole('alert')).toHaveTextContent('That password is too weak.')
  })

  it('still works if the API is unreachable (the API enforces the rule anyway)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    signUpMock.mockResolvedValue({ ok: true })
    renderSignUp()
    expect(await screen.findByText('Use your university email.')).toBeInTheDocument() // generic hint

    await fill('sara.test@cuiatd.edu.pk', 'long-enough-1')
    expect(signUpMock).toHaveBeenCalled()
  })
})
