import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listReportCases } from '../../api/moderation'
import { loadReportOptions } from '../../api/reports'
import { MEMBER, MODERATION_OPTIONS, MODERATOR, makeCaseRow } from '../../test/moderationFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { ModerationPage } from './ModerationPage'

vi.mock('../../api/moderation', () => ({ listReportCases: vi.fn() }))
vi.mock('../../api/reports', () => ({ loadReportOptions: vi.fn() }))
const listMock = vi.mocked(listReportCases)

const page = (items: ReturnType<typeof makeCaseRow>[]) => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  totalPages: 1,
})

beforeEach(() => {
  listMock.mockReset()
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(MODERATION_OPTIONS)
})

function renderQueue(route = '/moderation', profile = MODERATOR) {
  return renderWithAuth(<ModerationPage />, {
    path: '/moderation',
    route,
    session: SIGNED_IN,
    account: { status: 'ready', profile },
  })
}

describe('ModerationPage (MOD-01)', () => {
  it('shows a member the ordinary "Page not found" and asks the API nothing', async () => {
    renderQueue('/moderation', MEMBER)
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(listMock).not.toHaveBeenCalled()
  })

  it('lists one row per case, linking to the case, without any reporter', async () => {
    listMock.mockResolvedValue(page([makeCaseRow()]))
    renderQueue()

    const link = await screen.findByRole('link', { name: 'SQL notes' })
    expect(link).toHaveAttribute('href', '/moderation/reports/report-2')
    const row = link.closest('article')!
    expect(row).toHaveTextContent('By Ali Raza')
    expect(row).toHaveTextContent('Asking for money ×2')
    expect(row).toHaveTextContent('Waiting since')
    expect(row).toHaveTextContent('2 reports')
    expect(listMock).toHaveBeenCalledWith({ status: 'open', targetType: undefined, page: 1 })
  })

  it("takes the tab, type and page from the URL, with the API's status labels", async () => {
    // An old link to page 2 of a list that now fits on one page.
    listMock.mockResolvedValue({ items: [], page: 2, limit: 20, total: 3, totalPages: 1 })
    renderQueue('/moderation?status=resolved&type=user&page=2')

    expect(await screen.findByRole('heading', { name: 'Nothing on this page' })).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledWith({ status: 'resolved', targetType: 'user', page: 2 })
    const tabs = screen.getByRole('navigation', { name: 'Report status' })
    expect(within(tabs).getByRole('link', { name: 'Resolved' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page')
  })

  it('has a calm empty state for an empty open queue', async () => {
    listMock.mockResolvedValue(page([]))
    renderQueue()
    expect(await screen.findByRole('heading', { name: 'No open reports' })).toBeInTheDocument()
  })

  it('marks posts that are already hidden', async () => {
    listMock.mockResolvedValue(
      page([makeCaseRow({ target: { ...makeCaseRow().target, status: 'archived', hiddenByModerator: true } })]),
    )
    renderQueue('/moderation?status=resolved')
    expect(await screen.findByText('Hidden by a moderator')).toBeInTheDocument()
    expect(screen.getByText(/Last report/)).toBeInTheDocument()
  })
})
