import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listAudit } from '../../api/admin'
import { loadReportOptions } from '../../api/reports'
import { makeAuditItem } from '../../test/adminFixtures'
import { ADMIN, MODERATION_OPTIONS } from '../../test/moderationFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { AdminAuditPage } from './AdminAuditPage'

vi.mock('../../api/admin', () => ({ listAudit: vi.fn() }))
vi.mock('../../api/reports', () => ({ loadReportOptions: vi.fn() }))

beforeEach(() => {
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(MODERATION_OPTIONS)
  vi.mocked(listAudit)
    .mockReset()
    .mockResolvedValue({
      items: [
        makeAuditItem(),
        makeAuditItem({
          id: 'a2',
          action: 'hide_listing',
          actionLabel: 'Hid the listing',
          reasonLabel: 'Asking for money',
          note: null,
          details: { status: ['active', 'archived'] },
          target: { type: 'listing', id: 'listing-1', label: 'SQL notes' },
        }),
      ],
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    })
})

describe('AdminAuditPage', () => {
  it('shows each entry: what, on what, why, the before/after and who', async () => {
    renderWithAuth(<AdminAuditPage />, {
      path: '/admin/audit',
      session: SIGNED_IN,
      account: { status: 'ready', profile: ADMIN },
    })

    expect(await screen.findByText('Changed the role')).toBeInTheDocument()
    expect(screen.getByText('Role: member → moderator')).toBeInTheDocument()
    expect(screen.getByText('Reason: Appointed for the pilot')).toBeInTheDocument()
    expect(screen.getByText('Note: Agreed with the department for the pilot.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'SQL notes' })).toHaveAttribute('href', '/listings/listing-1')
    expect(screen.getByText('Status: active → archived')).toBeInTheDocument()
    expect(listAudit).toHaveBeenCalledWith({ action: undefined, page: 1 })
  })

  it('filters by action through the URL', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminAuditPage />, {
      path: '/admin/audit',
      session: SIGNED_IN,
      account: { status: 'ready', profile: ADMIN },
    })

    await user.click(await screen.findByRole('combobox', { name: 'Action' }))
    await user.click(screen.getByRole('option', { name: 'Hid the listing' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/admin/audit?action=hide_listing')
    expect(listAudit).toHaveBeenLastCalledWith({ action: 'hide_listing', page: 1 })
  })
})
