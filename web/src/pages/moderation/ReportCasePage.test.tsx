import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { loadExchangeOptions } from '../../api/exchanges'
import { getReportCase, resolveReportCase, restorePost } from '../../api/moderation'
import { loadReportOptions } from '../../api/reports'
import { EXCHANGE_OPTIONS } from '../../test/exchangeFixtures'
import { MEMBER, MODERATION_OPTIONS, MODERATOR, makeCase } from '../../test/moderationFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { ReportCasePage } from './ReportCasePage'

vi.mock('../../api/moderation', () => ({ getReportCase: vi.fn(), resolveReportCase: vi.fn(), restorePost: vi.fn() }))
vi.mock('../../api/reports', () => ({ loadReportOptions: vi.fn() }))
vi.mock('../../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/exchanges')>()),
  loadExchangeOptions: vi.fn(),
}))
const getMock = vi.mocked(getReportCase)
const resolveMock = vi.mocked(resolveReportCase)
const restoreMock = vi.mocked(restorePost)
const NOTE = 'Checked the listing: it asks for money.'

beforeEach(() => {
  getMock.mockReset()
  resolveMock.mockReset()
  restoreMock.mockReset()
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(MODERATION_OPTIONS)
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
})

function renderCase(profile = MODERATOR) {
  return renderWithAuth(<ReportCasePage />, {
    path: '/moderation/reports/:id',
    route: '/moderation/reports/report-2',
    session: SIGNED_IN,
    account: { status: 'ready', profile },
  })
}

describe('ReportCasePage (MOD-02)', () => {
  it('shows the target and "Report 1, 2" with their details, never a reporter', async () => {
    getMock.mockResolvedValue(makeCase())
    renderCase()

    expect(await screen.findByRole('heading', { level: 1, name: 'SQL notes' })).toBeInTheDocument()
    expect(getMock).toHaveBeenCalledWith('report-2')
    expect(screen.getByText('Open · 2 reports')).toBeInTheDocument()
    const reports = screen.getByRole('region', { name: /Reports \(2\)/ })
    expect(within(reports).getByText('Report 1')).toBeInTheDocument()
    expect(within(reports).getByText('Asked me for Rs 500 before handing it over.')).toBeInTheDocument()
    expect(within(reports).getByText('No details given.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open the listing/ })).toHaveAttribute('href', '/listings/listing-1')
  })

  it('shows exactly the actions the API allows', async () => {
    getMock.mockResolvedValue(makeCase())
    renderCase()

    expect(await screen.findByRole('button', { name: 'Hide listing' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dismiss reports' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Suspend account' })).not.toBeInTheDocument() // moderators can't
    expect(screen.queryByRole('button', { name: /Restore/ })).not.toBeInTheDocument()
  })

  it('hides a listing after a reason and a note, then says what was recorded', async () => {
    const user = userEvent.setup()
    getMock.mockResolvedValue(makeCase())
    resolveMock.mockResolvedValue(
      makeCase({
        status: 'closed',
        openReportCount: 0,
        viewerCan: { dismiss: false, hide: false, suspend: false, restore: true },
        history: [
          {
            id: 'h1',
            action: 'hide_listing',
            actionLabel: 'Hid the listing',
            reason: 'money',
            reasonLabel: 'Asking for money',
            note: NOTE,
            actor: { id: MODERATOR.id, displayName: 'Hamza Ali' },
            createdAt: '2026-11-11T10:00:00.000Z',
          },
        ],
      }),
    )
    renderCase()

    await user.click(await screen.findByRole('button', { name: 'Hide listing' }))
    const dialog = screen.getByRole('dialog', { name: 'Hide this listing?' })
    expect(dialog).toHaveTextContent('Ali Raza sees “Hidden by a moderator” with the rule you choose, never your note.')

    // Nothing is sent without a reason and a note.
    await user.click(within(dialog).getByRole('button', { name: 'Hide listing' }))
    expect(within(dialog).getByText('Choose a reason')).toBeInTheDocument()
    expect(within(dialog).getByText(/Add an internal note/)).toBeInTheDocument()
    expect(resolveMock).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('radio', { name: 'Asking for money' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Internal note' }), NOTE)
    await user.click(within(dialog).getByRole('button', { name: 'Hide listing' }))

    expect(resolveMock).toHaveBeenCalledWith('report-2', { action: 'hide_target', reason: 'money', note: NOTE })
    expect(await screen.findByText('Action recorded: Hid the listing · Asking for money.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore listing' })).toBeInTheDocument()
    expect(screen.getByText(`Note: ${NOTE}`)).toBeInTheDocument() // staff history shows notes
  })

  it('dismissing offers the dismiss reasons, not the rules', async () => {
    const user = userEvent.setup()
    getMock.mockResolvedValue(makeCase())
    renderCase()

    await user.click(await screen.findByRole('button', { name: 'Dismiss reports' }))
    const dialog = screen.getByRole('dialog', { name: 'Dismiss these reports?' })
    expect(within(dialog).getByRole('radio', { name: 'No rule was broken' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('radio', { name: 'Asking for money' })).not.toBeInTheDocument()
  })

  it('on 409 (someone else acted first) closes the dialog, explains, and reloads the case', async () => {
    const user = userEvent.setup()
    getMock.mockResolvedValue(makeCase())
    resolveMock.mockRejectedValue(
      new ApiError(409, 'REPORT_CLOSED', 'This case has already been handled. Reload to see what was done.'),
    )
    renderCase()

    await user.click(await screen.findByRole('button', { name: 'Dismiss reports' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'No rule was broken' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Internal note' }), NOTE)
    await user.click(within(dialog).getByRole('button', { name: 'Dismiss reports' }))

    expect(
      await screen.findByText('This case has already been handled. Reload to see what was done.'),
    ).toBeInTheDocument()
    expect(getMock).toHaveBeenCalledTimes(2)
  })

  it('restores a hidden listing and reloads the case', async () => {
    const user = userEvent.setup()
    getMock.mockResolvedValue(
      makeCase({
        status: 'closed',
        openReportCount: 0,
        viewerCan: { dismiss: false, hide: false, suspend: false, restore: true },
      }),
    )
    restoreMock.mockResolvedValue({} as never)
    renderCase()

    await user.click(await screen.findByRole('button', { name: 'Restore listing' }))
    const dialog = screen.getByRole('dialog', { name: 'Restore this listing?' })
    await user.click(within(dialog).getByRole('radio', { name: 'Hidden by mistake' }))
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Internal note' }),
      'Owner showed these are their own notes.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Restore listing' }))

    expect(restoreMock).toHaveBeenCalledWith('listing', 'listing-1', {
      reason: 'hidden_by_mistake',
      note: 'Owner showed these are their own notes.',
    })
    expect(await screen.findByText('Action recorded: Restored the listing.')).toBeInTheDocument()
    expect(getMock).toHaveBeenCalledTimes(2)
  })

  it('explains an own case instead of showing it', async () => {
    getMock.mockRejectedValue(new ApiError(403, 'OWN_CASE', 'This case is about you'))
    renderCase()
    expect(await screen.findByRole('heading', { name: 'Another staff member has to handle this' })).toBeInTheDocument()
  })

  it('is "Page not found" for a member', async () => {
    renderCase(MEMBER)
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(getMock).not.toHaveBeenCalled()
  })

  it('shows a linked exchange in the third person, with its request note', async () => {
    getMock.mockResolvedValue(
      makeCase({
        targetType: 'user',
        target: { ...makeCase().target, type: 'user', title: null, description: null, category: null },
        exchanges: [
          {
            id: 'ex-1',
            status: 'accepted',
            statusLabel: 'Accepted',
            mode: 'lend',
            note: 'Can I borrow it for the quiz?',
            listing: { id: 'l-2', title: 'Casio fx-991' },
            requester: { id: 'sara', displayName: 'Sara Khan' },
            owner: { id: 'ali-1', displayName: 'Ali Raza' },
            events: [
              {
                id: 'e1',
                type: 'accepted',
                actor: { id: 'ali-1', displayName: 'Ali Raza' },
                reason: null,
                reasonLabel: null,
                createdAt: '2026-11-09T10:00:00.000Z',
              },
            ],
            createdAt: '2026-11-08T10:00:00.000Z',
          },
        ],
      }),
    )
    renderCase()

    const card = await screen.findByRole('region', { name: 'Linked exchange' })
    expect(card).toHaveTextContent('Can I borrow it for the quiz?')
    expect(card).toHaveTextContent('Ali Raza accepted')
    expect(screen.getByRole('heading', { level: 1, name: 'Ali Raza' })).toBeInTheDocument()
  })
})
