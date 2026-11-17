import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithAuth } from '../../test/renderWithAuth'
import { stubPhoneScreen } from '../../test/phoneScreen'
import { Landing } from './Landing'

// The option endpoints never answer here: the page shows its fallback words meanwhile.
vi.mock('../../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/exchanges')>()),
  loadExchangeOptions: vi.fn(() => new Promise(() => {})),
}))
vi.mock('../../api/listings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/listings')>()),
  loadListingMeta: vi.fn(() => new Promise(() => {})),
}))

afterEach(() => vi.unstubAllGlobals())

describe('Landing', () => {
  it('on phones, the "What you can exchange" tiles are a swipe row keyboard users can reach', () => {
    stubPhoneScreen()
    renderWithAuth(<Landing />)

    const row = screen.getByRole('region', { name: 'Examples of what you can exchange' })
    expect(row).toHaveAttribute('tabindex', '0')
    expect(row).toHaveTextContent('Physical items')
  })

  it('on wider screens they stay a plain grid (no extra tab stop)', () => {
    renderWithAuth(<Landing />)
    expect(screen.queryByRole('region', { name: 'Examples of what you can exchange' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Things, notes and know-how.' })).toBeInTheDocument()
  })
})
