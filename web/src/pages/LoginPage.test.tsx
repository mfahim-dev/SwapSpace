import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { logIn } from '../auth/authActions'
import { renderWithAuth, SIGNED_IN } from '../test/renderWithAuth'
import { LoginPage } from './LoginPage'

vi.mock('../auth/authActions', () => ({ logIn: vi.fn() }))
const logInMock = vi.mocked(logIn)

beforeEach(() => {
  logInMock.mockReset()
})

function renderLogin(route = '/login') {
  return renderWithAuth(<LoginPage />, { path: '/login', route })
}

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup()
  if (email) await user.type(screen.getByLabelText('University email'), email)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  return user
}

describe('LoginPage', () => {
  it('shows field errors and focuses the first one when the form is empty', async () => {
    renderLogin()
    await fillAndSubmit('', '')

    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(screen.getByLabelText('University email')).toHaveFocus()
    expect(screen.getByLabelText('University email')).toHaveAttribute('aria-invalid', 'true')
    expect(logInMock).not.toHaveBeenCalled()
  })

  it('links each error to its field for screen readers', async () => {
    renderLogin()
    await fillAndSubmit('', '')

    expect(screen.getByLabelText('University email')).toHaveAccessibleDescription('Enter your email address.')
  })

  it('logs in with the trimmed email', async () => {
    logInMock.mockResolvedValue({ ok: true })
    renderLogin()
    await fillAndSubmit('  sara.test@cuiatd.edu.pk ', 'secret-pass')

    expect(logInMock).toHaveBeenCalledWith('sara.test@cuiatd.edu.pk', 'secret-pass', undefined)
  })

  it('keeps you signed in by default, and remembers an untick for shared computers', async () => {
    localStorage.clear()
    logInMock.mockResolvedValue({ ok: true })
    renderLogin()
    const box = screen.getByRole('checkbox', { name: 'Keep me signed in' })
    expect(box).toBeChecked()
    expect(box).toHaveAccessibleDescription(/shared or lab computer/)

    const user = userEvent.setup()
    await user.click(box)
    await fillAndSubmit('sara.test@cuiatd.edu.pk', 'secret-pass')

    expect(localStorage.getItem('swapspace-remember-me')).toBe('no')
    localStorage.clear()
  })

  it('shows a clear message for a wrong password', async () => {
    logInMock.mockResolvedValue({
      ok: false,
      code: 'invalid_credentials',
      message: 'That email and password don’t match.',
    })
    renderLogin()
    await fillAndSubmit('sara.test@cuiatd.edu.pk', 'wrong')

    expect(await screen.findByRole('alert')).toHaveTextContent('That email and password don’t match.')
  })

  it('sends an unconfirmed account to the code page, keeping the email', async () => {
    logInMock.mockResolvedValue({ ok: false, code: 'email_not_confirmed', message: 'Please confirm your email first.' })
    renderLogin()
    const user = await fillAndSubmit('sara.test@cuiatd.edu.pk', 'secret-pass')

    await user.click(await screen.findByRole('link', { name: 'Enter your code' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/signup/verify')
  })

  it('can show and hide the password', async () => {
    renderLogin()
    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: 'Show password' })

    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    await user.click(toggle)
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
  })

  it('sends a signed-in user on to the page they wanted', () => {
    renderWithAuth(<LoginPage />, { path: '/login', route: '/login?next=%2Fprofile', session: SIGNED_IN })
    expect(screen.getByTestId('location')).toHaveTextContent('/profile')
  })

  it('ignores a "next" that points to another website', () => {
    renderWithAuth(<LoginPage />, { path: '/login', route: '/login?next=%2F%2Fevil.example', session: SIGNED_IN })
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
  })
})
