import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EXCHANGE_OPTIONS, makeExchange } from '../../test/exchangeFixtures'
import { Stepper } from './exchangeDisplay'

// DESIGN.md §6.8: Pending → Accepted → In progress → Completed, from the status only.
describe('Stepper', () => {
  const stepTexts = () => screen.getAllByRole('listitem').map((item) => item.textContent)

  it('marks earlier steps done and the current one as the current step', () => {
    render(<Stepper exchange={makeExchange({ status: 'in_progress' })} options={EXCHANGE_OPTIONS} />)
    expect(stepTexts()).toEqual([
      'Pending (done)',
      'Accepted (done)',
      'In progress (current step)',
      'Completed (to do)',
    ])
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('In progress')
  })

  it('shows every step done once completed', () => {
    render(<Stepper exchange={makeExchange({ status: 'completed' })} options={EXCHANGE_OPTIONS} />)
    expect(stepTexts().every((text) => text?.endsWith('(done)'))).toBe(true)
  })

  it('ends a declined request with a ✕ step after the steps it reached', () => {
    render(<Stepper exchange={makeExchange({ status: 'rejected', events: [] })} options={EXCHANGE_OPTIONS} />)
    expect(stepTexts()).toEqual(['Pending (done)', 'Declined'])
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveClass('stepper__step--ended')
  })

  it('reads how far a cancelled exchange got from its history', () => {
    const event = (toStatus: string) => ({
      id: toStatus,
      type: toStatus,
      fromStatus: null,
      toStatus,
      reason: null,
      actor: { id: 'a', displayName: 'Ali R.' },
      createdAt: '2026-11-08T10:00:00.000Z',
    })
    render(
      <Stepper
        exchange={makeExchange({
          status: 'cancelled',
          events: [event('pending'), event('accepted'), event('cancelled')],
        })}
        options={EXCHANGE_OPTIONS}
      />,
    )
    expect(stepTexts()).toEqual(['Pending (done)', 'Accepted (done)', 'Cancelled'])
  })
})
