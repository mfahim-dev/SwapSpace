import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { decideAppeal, listAppeals, type AppealRow } from '../../api/appeals'
import { ApiError } from '../../api/client'
import { loadReportOptions } from '../../api/reports'
import { makeAppeal, MEMBER, MODERATION_OPTIONS, MODERATOR } from '../../test/moderationFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { AppealsPage } from './AppealsPage'

vi.mock('../../api/appeals', () => ({ listAppeals: vi.fn(), decideAppeal: vi.fn() }))
vi.mock('../../api/reports', () => ({ loadReportOptions: vi.fn() }))
const listMock = vi.mocked(listAppeals)
const decideMock = vi.mocked(decideAppeal)
const NOTE = 'Compared the photos with the textbook pages.'
const page = (items: AppealRow[]) => ({ items, page: 1, limit: 20, total: items.length, totalPages: 1 })

beforeEach(() => {
  listMock.mockReset().mockResolvedValue(page([makeAppeal()]))
  decideMock.mockReset()
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(MODERATION_OPTIONS)
})

function renderAppeals(profile: object = MODERATOR, route = '/moderation/appeals') {
  return renderWithAuth(<AppealsPage />, {
    path: '/moderation/appeals',
    route,
    session: SIGNED_IN,
    account: { status: 'ready', profile: profile as typeof MODERATOR },
  })
}

describe('AppealsPage (MOD-03)', () => {
  it('is "Page not found" for members, without asking the API', async () => {
    renderAppeals(MEMBER)
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(listMock).not.toHaveBeenCalled()
  })

  it("shows the hide (reason, who, staff note), the owner's message and the case link", async () => {
    renderAppeals()
    expect(await screen.findByRole('link', { name: 'SQL notes' })).toHaveAttribute('href', '/listings/listing-1')
    expect(listMock).toHaveBeenCalledWith({ status: 'pending', page: 1 })
    expect(screen.getByText(/Pirated or copyrighted material · by Mona Mod/)).toBeInTheDocument()
    expect(screen.getByText('Looked like a scanned textbook.')).toBeInTheDocument()
    expect(screen.getByText('These are my own handwritten notes, not a scan of the book.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the reports and history' })).toHaveAttribute(
      'href',
      '/moderation/reports/report-1',
    )
    const sections = screen.getByRole('navigation', { name: 'Moderation sections' })
    expect(within(sections).getByRole('link', { name: 'Appeals' })).toHaveAttribute('aria-current', 'page')
  })

  it('says why the staff member who hid it cannot decide (no buttons)', async () => {
    listMock.mockResolvedValue(
      page([makeAppeal({ viewerCan: { decide: false }, decideBlockedReason: 'own_decision' })]),
    )
    renderAppeals()
    expect(await screen.findByText('You hid this post, so another staff member has to review it.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Keep it hidden' })).not.toBeInTheDocument()
  })

  it('restores: reason from the overturn list + note, then a status line and a fresh list', async () => {
    const user = userEvent.setup()
    decideMock.mockResolvedValue(makeAppeal({ status: 'overturned', statusLabel: 'Overturned' }))
    renderAppeals()
    await user.click(await screen.findByRole('button', { name: 'Restore the listing' }))

    const dialog = screen.getByRole('dialog', { name: 'Restore “SQL notes”?' })
    expect(within(dialog).queryByRole('radio', { name: 'The rule was broken' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Restore the listing' }))
    expect(within(dialog).getByText('Choose a reason')).toBeInTheDocument() // nothing sent yet
    expect(decideMock).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('radio', { name: 'Hidden by mistake' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Internal note' }), NOTE)
    await user.click(within(dialog).getByRole('button', { name: 'Restore the listing' }))

    expect(decideMock).toHaveBeenCalledWith('appeal-1', {
      outcome: 'overturned',
      reason: 'hidden_by_mistake',
      note: NOTE,
    })
    const status = await screen.findByText(
      /Appeal decided: Overturned\. “SQL notes” is visible to other students again\./,
    )
    expect(status.closest('[role="status"]')).toHaveFocus()
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it('keeps it hidden with a reason from the uphold list', async () => {
    const user = userEvent.setup()
    decideMock.mockResolvedValue(makeAppeal({ status: 'upheld', statusLabel: 'Hide upheld' }))
    renderAppeals()
    await user.click(await screen.findByRole('button', { name: 'Keep it hidden' }))
    const dialog = screen.getByRole('dialog', { name: 'Keep “SQL notes” hidden?' })
    await user.click(within(dialog).getByRole('radio', { name: 'Nothing new in your message' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Internal note' }), NOTE)
    await user.click(within(dialog).getByRole('button', { name: 'Keep it hidden' }))
    expect(decideMock).toHaveBeenCalledWith('appeal-1', { outcome: 'upheld', reason: 'nothing_new', note: NOTE })
    expect(await screen.findByText(/stays hidden, and Ali Raza sees your reason/)).toBeInTheDocument()
  })

  it("someone else was faster: the API's 409 message, and the list reloads", async () => {
    const user = userEvent.setup()
    decideMock.mockRejectedValue(
      new ApiError(409, 'APPEAL_DECIDED', 'This appeal has already been decided. Reload to see the result.'),
    )
    renderAppeals()
    await user.click(await screen.findByRole('button', { name: 'Keep it hidden' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'The rule was broken' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Internal note' }), NOTE)
    await user.click(within(dialog).getByRole('button', { name: 'Keep it hidden' }))
    expect(
      await screen.findByText('This appeal has already been decided. Reload to see the result.'),
    ).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it('decided tab: the outcome, who decided and the reason', async () => {
    listMock.mockResolvedValue(
      page([
        makeAppeal({
          status: 'upheld',
          statusLabel: 'Hide upheld',
          decidedAt: '2026-11-12T10:00:00.000Z',
          decidedReasonLabel: 'The rule was broken',
          decidedBy: { id: 'mod-3', displayName: 'Omar Mod' },
          viewerCan: { decide: false },
        }),
      ]),
    )
    renderAppeals(MODERATOR, '/moderation/appeals?status=decided')
    expect(await screen.findByText(/by Omar Mod on .*: The rule was broken/)).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledWith({ status: 'decided', page: 1 })
    expect(screen.queryByRole('button', { name: 'Keep it hidden' })).not.toBeInTheDocument()
  })

  it('empty queue', async () => {
    listMock.mockResolvedValue(page([]))
    renderAppeals()
    expect(await screen.findByRole('heading', { name: 'No appeals waiting' })).toBeInTheDocument()
  })
})
