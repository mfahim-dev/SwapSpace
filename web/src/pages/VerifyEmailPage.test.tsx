import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resendConfirmation, verifySignupCode } from '../auth/authActions'
import { renderWithAuth, SIGNED_IN } from '../test/renderWithAuth'
import { digitsOnly } from '../lib/signupCode'
import { VerifyEmailPage } from './VerifyEmailPage'

vi.mock('../auth/authActions', () => ({
  verifySignupCode: vi.fn(),
  resendConfirmation: vi.fn(),
}))
const verifyMock = vi.mocked(verifySignupCode)
const resendMock = vi.mocked(resendConfirmation)

beforeEach(() => {
  verifyMock.mockReset()
  resendMock.mockReset()
})

const EMAIL = 'sara.test@cuiatd.edu.pk'

function renderVerify(state?: { email?: string; justSent?: boolean }) {
  return renderWithAuth(<VerifyEmailPage />, {
    path: '/signup/verify',
    route: { pathname: '/signup/verify', state },
  })
}

describe('digitsOnly', () => {
  it('keeps digits from a pasted "123 456" or "123-456" and stops at 6', () => {
    expect(digitsOnly('123 456')).toBe('123456')
    expect(digitsOnly('123-4567')).toBe('123456')
    expect(digitsOnly('abc')).toBe('')
  })
})

describe('VerifyEmailPage', () => {
  it('names the email the code went to and focuses the code field', () => {
    renderVerify({ email: EMAIL, justSent: true })

    expect(screen.getByText(EMAIL)).toBeInTheDocument()
    expect(screen.queryByLabelText('University email')).not.toBeInTheDocument()
    const code = screen.getByLabelText('6-digit code')
    expect(code).toHaveFocus()
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    expect(code).toHaveAttribute('inputmode', 'numeric')
  })

  it('cleans a pasted code and sends it with the email', async () => {
    verifyMock.mockResolvedValue({ ok: true })
    renderVerify({ email: EMAIL })
    const user = userEvent.setup()

    await user.click(screen.getByLabelText('6-digit code'))
    await user.paste('482 913')
    expect(screen.getByLabelText('6-digit code')).toHaveValue('482913')
    await user.click(screen.getByRole('button', { name: 'Confirm email' }))

    expect(verifyMock).toHaveBeenCalledWith(EMAIL, '482913')
  })

  it('asks for all 6 digits before calling Supabase', async () => {
    renderVerify({ email: EMAIL })
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('6-digit code'), '123')
    await user.click(screen.getByRole('button', { name: 'Confirm email' }))

    expect(screen.getByText('Enter all 6 digits from the email.')).toBeInTheDocument()
    expect(screen.getByLabelText('6-digit code')).toHaveFocus()
    expect(verifyMock).not.toHaveBeenCalled()
  })

  it('shows a wrong or expired code in plain words', async () => {
    verifyMock.mockResolvedValue({ ok: false, code: 'otp_expired', message: 'That code is wrong or has expired.' })
    renderVerify({ email: EMAIL })
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('6-digit code'), '000000')
    await user.click(screen.getByRole('button', { name: 'Confirm email' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That code is wrong or has expired.')
  })

  it('asks for the email again after a reload (no history state)', async () => {
    verifyMock.mockResolvedValue({ ok: true })
    renderVerify()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('6-digit code'), '482913')
    await user.click(screen.getByRole('button', { name: 'Confirm email' }))
    expect(screen.getByText('Enter the email you signed up with.')).toBeInTheDocument()
    expect(verifyMock).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('University email'), EMAIL)
    await user.click(screen.getByRole('button', { name: 'Confirm email' }))
    expect(verifyMock).toHaveBeenCalledWith(EMAIL, '482913')
  })

  it('waits a minute before offering a new code right after sign-up', async () => {
    resendMock.mockResolvedValue({ ok: true })
    renderVerify({ email: EMAIL, justSent: true })
    expect(screen.getByRole('button', { name: /Send a new code in \d+s/ })).toBeDisabled()
  })

  it('sends a new code when coming from log-in', async () => {
    resendMock.mockResolvedValue({ ok: true })
    renderVerify({ email: EMAIL })
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Send a new code' }))

    expect(resendMock).toHaveBeenCalledWith(EMAIL, undefined)
    expect(await screen.findByText(/We sent a new code/)).toBeInTheDocument()
  })

  it('goes on to profile set-up once signed in', () => {
    renderWithAuth(<VerifyEmailPage />, { path: '/signup/verify', session: SIGNED_IN })
    expect(screen.getByTestId('location')).toHaveTextContent('/profile')
  })
})
