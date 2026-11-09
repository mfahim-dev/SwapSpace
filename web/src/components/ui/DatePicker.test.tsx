import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DatePicker } from './DatePicker'

// The picker works in plain "YYYY-MM-DD" strings, so these tests have no time zones.
function Harness({ min = '2026-11-01', max = '2026-11-30' }: { min?: string; max?: string }) {
  const [value, setValue] = useState('')
  return <DatePicker label="Return it by" value={value} onChange={setValue} min={min} max={max} />
}

describe('DatePicker', () => {
  it('opens the calendar and picks a day', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: /Choose a date/ }))
    const grid = screen.getByRole('group', { name: 'Return it by' })
    await user.click(within(grid).getByRole('button', { name: 'Wednesday, 11 November 2026' }))

    // The toggle now shows the chosen date, and the calendar has closed.
    expect(screen.getByRole('button', { name: /Wednesday, 11 November 2026/ })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Return it by' })).not.toBeInTheDocument()
  })

  it("won't pick a day outside min..max", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DatePicker label="Day" value="" onChange={onChange} min="2026-11-10" max="2026-11-20" />)

    await user.click(screen.getByRole('button', { name: /Choose a date/ }))
    const grid = screen.getByRole('group', { name: 'Day' })
    // The 5th is before the minimum: it's disabled and clicking it does nothing.
    const outside = within(grid).getByRole('button', { name: 'Thursday, 5 November 2026' })
    expect(outside).toHaveAttribute('aria-disabled', 'true')
    await user.click(outside)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('moves by arrow keys and chooses with Enter', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DatePicker label="Day" value="2026-11-10" onChange={onChange} min="2026-11-01" max="2026-11-30" />)

    // Only the toggle button exists before the calendar opens.
    await user.click(screen.getByRole('button'))
    const grid = screen.getByRole('group', { name: 'Day' })
    // Focus starts on the selected day (the 10th); one step right is the 11th.
    within(grid).getByRole('button', { name: 'Tuesday, 10 November 2026' }).focus()
    await user.keyboard('{ArrowRight}{Enter}')
    expect(onChange).toHaveBeenCalledWith('2026-11-11')
  })
})
