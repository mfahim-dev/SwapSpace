import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { loadExchangeOptions } from '../api/exchanges'
import { EXCHANGE_OPTIONS } from '../test/exchangeFixtures'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { HelpPage } from './HelpPage'

vi.mock('../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/exchanges')>()),
  loadExchangeOptions: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
})

describe('HelpPage (HELP-01)', () => {
  it('explains the steps with the real stepper and status badges, labelled as a sample', async () => {
    renderWithAuth(<HelpPage />, { path: '/help' })

    expect(screen.getByRole('heading', { level: 1, name: 'How an exchange works' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Sample exchange progress' })).toBeInTheDocument()
    expect(screen.getByText(/^Sample:/)).toBeInTheDocument()
    expect(await screen.findByText('Declined')).toBeInTheDocument() // label from the API, not "rejected"
  })

  it('uses the API limits for meeting hours and how long contacts stay visible', async () => {
    renderWithAuth(<HelpPage />, { path: '/help' })

    const { earliestStart, latestStart } = EXCHANGE_OPTIONS.limits.meeting
    expect(
      await screen.findByText(new RegExp(`between ${earliestStart} and ${latestStart} campus time`)),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        new RegExp(`for ${EXCHANGE_OPTIONS.limits.contactVisibleDaysAfterCompletion} days after it completes`),
      ),
    ).toBeInTheDocument()
  })

  it('still reads fine if the options fail to load', async () => {
    vi.mocked(loadExchangeOptions).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline'))
    renderWithAuth(<HelpPage />, { path: '/help' })

    expect(await screen.findByText(/Meet at a listed campus spot\./)).toBeInTheDocument()
    expect(screen.queryByText('Declined')).not.toBeInTheDocument()
  })

  it('ends with the right next step for visitors and members', () => {
    const { unmount } = renderWithAuth(<HelpPage />, { path: '/help' })
    expect(screen.getByRole('link', { name: /Join with campus email/ })).toHaveAttribute('href', '/signup')
    unmount()

    renderWithAuth(<HelpPage />, { path: '/help', session: SIGNED_IN, account: { status: 'ready', profile: SARA } })
    expect(screen.getByRole('link', { name: /Browse listings/ })).toHaveAttribute('href', '/listings')
  })
})
