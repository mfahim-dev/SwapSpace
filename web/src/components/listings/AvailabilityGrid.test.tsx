import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { OPTIONS } from '../../test/listingFixtures'
import { AvailabilityGrid, AvailabilityView } from './AvailabilityGrid'

function Harness({ initial = [], onChange = vi.fn() }: { initial?: string[]; onChange?: (v: string[]) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <AvailabilityGrid
      legend="When are you usually free to meet? (optional)"
      hint="Pick the times you are usually free."
      options={OPTIONS}
      value={value}
      onChange={(v) => {
        setValue(v)
        onChange(v)
      }}
    />
  )
}

describe('AvailabilityGrid (simple chips)', () => {
  it('offers Weekdays and Weekends x the API parts of the day, plus Flexible', () => {
    render(<Harness />)

    const weekdays = screen.getByRole('group', { name: 'Weekdays (Mon to Fri)' })
    expect(within(weekdays).getAllByRole('checkbox')).toHaveLength(3)
    expect(within(weekdays).getByRole('checkbox', { name: 'Weekdays, evening (17:00–21:00)' })).not.toBeChecked()
    expect(within(screen.getByRole('group', { name: 'Weekends (Sat and Sun)' })).getAllByRole('checkbox')).toHaveLength(
      3,
    )
    expect(screen.getByRole('checkbox', { name: 'Flexible, any time' })).toBeChecked() // nothing chosen
    expect(screen.getByText('Nothing chosen: shown as "Flexible".')).toBeInTheDocument()
  })

  it('a chip stands for its API slots, reported in the API order', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await user.click(screen.getByRole('checkbox', { name: 'Weekends, morning (8:00–12:00)' }))
    await user.click(screen.getByRole('checkbox', { name: 'Weekdays, evening (17:00–21:00)' }))

    expect(onChange).toHaveBeenLastCalledWith([
      'mon_evening',
      'tue_evening',
      'wed_evening',
      'thu_evening',
      'fri_evening',
      'sat_morning',
      'sun_morning',
    ])
    expect(screen.getByRole('checkbox', { name: 'Flexible, any time' })).not.toBeChecked()
  })

  it('a second press clears just that chip', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness initial={['sat_evening', 'sun_evening', 'sat_morning', 'sun_morning']} onChange={onChange} />)

    const evening = screen.getByRole('checkbox', { name: 'Weekends, evening (17:00–21:00)' })
    expect(evening).toBeChecked()
    await user.click(evening)

    expect(onChange).toHaveBeenLastCalledWith(['sat_morning', 'sun_morning'])
  })

  it('Flexible clears everything', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <Harness
        initial={['mon_morning', 'tue_morning', 'wed_morning', 'thu_morning', 'fri_morning']}
        onChange={onChange}
      />,
    )

    await user.click(screen.getByRole('checkbox', { name: 'Flexible, any time' }))

    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('keeps times chosen earlier that no chip stands for, says so, and lets you remove them', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness initial={['tue_morning']} onChange={onChange} />)

    expect(screen.getByRole('checkbox', { name: 'Weekdays, morning (8:00–12:00)' })).not.toBeChecked()
    expect(screen.getByText(/Also kept: 1 specific time you chose earlier/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove it' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('works with the keyboard: Tab to a chip, Space turns it on', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    screen.getByRole('checkbox', { name: 'Weekdays, morning (8:00–12:00)' }).focus()
    await user.keyboard(' ')

    expect(onChange).toHaveBeenLastCalledWith([
      'mon_morning',
      'tue_morning',
      'wed_morning',
      'thu_morning',
      'fri_morning',
    ])
  })
})

describe('AvailabilityView (listing page)', () => {
  it('says "Flexible" when nothing was chosen', () => {
    render(<AvailabilityView options={OPTIONS} value={[]} />)

    expect(screen.getByText('Flexible')).toBeInTheDocument()
  })

  it('lists only the days with times, in week order, instead of a 21-cell grid', () => {
    render(<AvailabilityView options={OPTIONS} value={['sat_evening', 'tue_morning', 'tue_evening']} />)

    const days = screen.getAllByRole('listitem')
    expect(days).toHaveLength(2)
    expect(days[0]).toHaveTextContent('Tuesday')
    expect(days[0]).toHaveTextContent('Morning')
    expect(days[0]).toHaveTextContent('Evening')
    expect(days[1]).toHaveTextContent('Saturday')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
