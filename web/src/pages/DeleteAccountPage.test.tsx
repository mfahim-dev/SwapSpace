import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelDeletion,
  getDeletionStatus,
  scheduleDeletion,
  sendDeletionCode,
  verifyDeletionCode,
  type DeletionStatus,
} from '../api/accountDeletion'
import { getAuthConfig } from '../api/authConfig'
import { ApiError } from '../api/client'
import { loadExchangeOptions } from '../api/exchanges'
import { logIn } from '../auth/authActions'
import { RequireSignedIn } from '../auth/RequireSignedIn'
import { EXCHANGE_OPTIONS } from '../test/exchangeFixtures'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { DeleteAccountPage } from './DeleteAccountPage'

vi.mock('../api/accountDeletion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/accountDeletion')>()),
  getDeletionStatus: vi.fn(),
  sendDeletionCode: vi.fn(),
  verifyDeletionCode: vi.fn(),
  scheduleDeletion: vi.fn(),
  cancelDeletion: vi.fn(),
}))
vi.mock('../api/authConfig', () => ({ getAuthConfig: vi.fn() }))
vi.mock('../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/exchanges')>()),
  loadExchangeOptions: vi.fn(),
}))
vi.mock('../auth/authActions', () => ({ logIn: vi.fn() }))

const READY = { status: 'ready' as const, profile: SARA }
const status = (over: Partial<DeletionStatus> = {}): DeletionStatus => ({
  status: 'none',
  deletionDueAt: null,
  canStart: true,
  available: true,
  blockers: { staff: false, openExchanges: [] },
  code: null,
  limits: { gracePeriodDays: 7, codeLength: 6, codeMinutes: 15, passwordMinutes: 10 },
  ...over,
})
const render = () =>
  renderWithAuth(<DeleteAccountPage />, { path: '/profile/delete', session: SIGNED_IN, account: READY })

beforeEach(() => {
  vi.mocked(getDeletionStatus).mockReset().mockResolvedValue(status())
  vi.mocked(sendDeletionCode).mockReset().mockResolvedValue({ sentTo: SARA.email, expiresAt: 'x' })
  vi.mocked(verifyDeletionCode).mockReset().mockResolvedValue({ verifiedUntil: 'x' })
  vi.mocked(scheduleDeletion).mockReset().mockResolvedValue({ deletionDueAt: '2026-11-30T10:00:00.000Z' })
  vi.mocked(cancelDeletion).mockReset().mockResolvedValue({ status: 'none' })
  vi.mocked(getAuthConfig)
    .mockReset()
    .mockResolvedValue({ allowedEmailDomains: ['cuiatd.edu.pk'], supportEmail: null })
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
  vi.mocked(logIn).mockReset().mockResolvedValue({ ok: true })
})

describe('DeleteAccountPage', () => {
  it('explains what happens, then asks for the emailed code and the password, then schedules it', async () => {
    const user = userEvent.setup()
    const { auth } = render()

    expect(await screen.findByRole('heading', { name: 'What happens' })).toBeInTheDocument()
    expect(screen.getByText(/7 days/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Email me a code/ }))
    expect(sendDeletionCode).toHaveBeenCalled()

    await user.type(await screen.findByLabelText('6-digit code'), '482 913')
    await user.click(screen.getByRole('button', { name: 'Confirm code' }))
    expect(verifyDeletionCode).toHaveBeenCalledWith('482913')

    await user.type(await screen.findByLabelText('Password'), 'correct horse')
    await user.click(screen.getByRole('button', { name: /Delete my account/ }))

    // Signing in again first, so the API sees a fresh password; then the deletion; then reload.
    expect(logIn).toHaveBeenCalledWith(SARA.email, 'correct horse', undefined)
    await waitFor(() => expect(scheduleDeletion).toHaveBeenCalled())
    expect(vi.mocked(logIn).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(scheduleDeletion).mock.invocationCallOrder[0]!,
    )
    expect(auth.reloadAccount).toHaveBeenCalled()
  })

  it('a wrong code says how many tries are left', async () => {
    const user = userEvent.setup()
    vi.mocked(getDeletionStatus).mockResolvedValue(
      status({ code: { sentAt: new Date().toISOString(), expiresAt: 'x', verified: false, verifiedUntil: null } }),
    )
    vi.mocked(verifyDeletionCode).mockRejectedValue(
      new ApiError(400, 'WRONG_CODE', "That code isn't right. Check the email and try again.", { attemptsLeft: 3 }),
    )
    render()

    await user.type(await screen.findByLabelText('6-digit code'), '000000')
    await user.click(screen.getByRole('button', { name: 'Confirm code' }))
    expect(await screen.findByText(/That code isn't right.*3 tries left/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send a new code in/ })).toBeDisabled() // sent less than a minute ago
  })

  it('a wrong password never reaches the deletion', async () => {
    const user = userEvent.setup()
    vi.mocked(getDeletionStatus).mockResolvedValue(
      status({ code: { sentAt: 'x', expiresAt: 'x', verified: true, verifiedUntil: 'x' } }),
    )
    vi.mocked(logIn).mockResolvedValue({ ok: false, code: 'invalid_credentials', message: 'Invalid login credentials' })
    render()

    await user.type(await screen.findByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: /Delete my account/ }))
    await waitFor(() => expect(logIn).toHaveBeenCalled())
    expect(scheduleDeletion).not.toHaveBeenCalled()
  })

  it('open exchanges block it, with links to finish them', async () => {
    vi.mocked(getDeletionStatus).mockResolvedValue(
      status({
        canStart: false,
        blockers: { staff: false, openExchanges: [{ id: 'x1', title: 'Arduino Uno starter kit', status: 'accepted' }] },
      }),
    )
    render()

    expect(await screen.findByRole('heading', { name: 'Finish or cancel these first' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Arduino Uno starter kit' })).toHaveAttribute('href', '/exchanges/x1')
    expect(screen.queryByRole('button', { name: /Email me a code/ })).not.toBeInTheDocument()
  })

  it('staff accounts are told to become members first', async () => {
    vi.mocked(getDeletionStatus).mockResolvedValue(
      status({ canStart: false, blockers: { staff: true, openExchanges: [] } }),
    )
    render()
    expect(await screen.findByText("Staff accounts can't be deleted here")).toBeInTheDocument()
  })
})

describe('while the account waits to be deleted', () => {
  it('every signed-in page shows the date with Keep my account and Log out', async () => {
    const user = userEvent.setup()
    const leaving = {
      ...SARA,
      deletion: { requestedAt: '2026-11-23T10:00:00.000Z', dueAt: '2026-11-30T10:00:00.000Z' },
    }
    const { auth } = renderWithAuth(<RequireSignedIn>{() => <p>Home</p>}</RequireSignedIn>, {
      session: SIGNED_IN,
      account: { status: 'ready', profile: leaving },
    })

    expect(
      screen.getByRole('heading', { name: /Your account will be deleted on Monday, 30 November 2026/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Home')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Keep my account/ }))
    expect(cancelDeletion).toHaveBeenCalled()
    await waitFor(() => expect(auth.reloadAccount).toHaveBeenCalled())

    await user.click(screen.getByRole('button', { name: /Log out/ }))
    expect(auth.signOut).toHaveBeenCalled()
  })
})
