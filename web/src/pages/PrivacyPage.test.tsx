import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAuthConfig } from '../api/authConfig'
import { ApiError } from '../api/client'
import { loadExchangeOptions } from '../api/exchanges'
import { EXCHANGE_OPTIONS } from '../test/exchangeFixtures'
import { renderWithAuth } from '../test/renderWithAuth'
import { PrivacyPage } from './PrivacyPage'

vi.mock('../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/exchanges')>()),
  loadExchangeOptions: vi.fn(),
}))
vi.mock('../api/authConfig', () => ({ getAuthConfig: vi.fn() }))

beforeEach(() => {
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
  vi.mocked(getAuthConfig)
    .mockReset()
    .mockResolvedValue({ allowedEmailDomains: ['cuiatd.edu.pk'], supportEmail: 'support@example.org' })
})

describe('PrivacyPage (PRIV-01)', () => {
  it('opens with the short version, then the details in plain sections', () => {
    renderWithAuth(<PrivacyPage />, { path: '/privacy' })

    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument()
    expect(screen.getByText(/Last updated/)).toBeInTheDocument()
    expect(screen.getByText('We never see your password.')).toBeInTheDocument()
    for (const name of [
      'The short version',
      'Who runs SwapSpace',
      'What we keep',
      'Who can see what',
      'Services that handle your data',
      'How long we keep it',
      'Your choices',
      'Your browser',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
  })

  it('names the support address and the contact-deletion days from the API', async () => {
    renderWithAuth(<PrivacyPage />, { path: '/privacy' })

    const days = EXCHANGE_OPTIONS.limits.contactVisibleDaysAfterCompletion
    expect(await screen.findByText(new RegExp(`${days} days after it's completed`))).toBeInTheDocument()
    const links = await screen.findAllByRole('link', { name: 'support@example.org' })
    expect(links[0]).toHaveAttribute('href', 'mailto:support@example.org')
  })

  it('still reads fine if the API is unreachable', async () => {
    vi.mocked(loadExchangeOptions).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline'))
    vi.mocked(getAuthConfig).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline'))
    renderWithAuth(<PrivacyPage />, { path: '/privacy' })

    expect(await screen.findByText(/soon after it's completed/)).toBeInTheDocument()
    expect(screen.getAllByText(/a SwapSpace admin/).length).toBeGreaterThan(0)
  })
})
