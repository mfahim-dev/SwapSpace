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
      hint="Tick the times you're usually free."
      options={OPTIONS}
      value={value}
      onChange={(v) => {
        setValue(v)
        onChange(v)
      }}
    />
  )
}

describe('AvailabilityGrid', () => {
  it('draws the week from the API: 7 day rows x 3 parts, each cell a named checkbox', () => {
    render(<Harness />)

    const group = screen.getByRole('group', { name: 'When are you usually free to meet? (optional)' })
    expect(within(group).getAllByRole('checkbox')).toHaveLength(21)
    expect(screen.getByRole('checkbox', { name: 'Tuesday morning' })).not.toBeChecked()
    expect(screen.getByRole('columnheader', { name: /Morning/ })).toHaveTextContent('8:00–12:00')
    expect(screen.getByText('Nothing ticked: shown as "Flexible".')).toBeInTheDocument()
  })

  it('ticks single slots and reports them in the API order, not click order', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await user.click(screen.getByRole('checkbox', { name: 'Saturday evening' }))
    await user.click(screen.getByRole('checkbox', { name: 'Tuesday morning' }))

    expect(onChange).toHaveBeenLastCalledWith(['tue_morning', 'sat_evening'])
    expect(screen.getByText('2 of 21 times ticked')).toBeInTheDocument()
  })

  it('fills a whole day from the day header, and clears it on a second press', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    const monday = screen.getByRole('button', { name: 'Mon, select the whole day' })
    await user.click(monday)
    expect(onChange).toHaveBeenLastCalledWith(['mon_morning', 'mon_afternoon', 'mon_evening'])
    expect(screen.getByRole('button', { name: 'Mon, clear the whole day' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Mon, clear the whole day' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('fills a whole column (e.g. every evening) without touching other ticks', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness initial={['wed_morning']} onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Evening, select every day' }))

    const last = onChange.mock.lastCall![0] as string[]
    expect(last).toHaveLength(8) // 7 evenings + Wednesday morning
    expect(last).toContain('wed_morning')
    expect(last.filter((v) => v.endsWith('_evening'))).toHaveLength(7)
  })

  it('has a Clear button once something is ticked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness initial={['mon_morning', 'fri_evening']} onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    expect(onChange).toHaveBeenLastCalledWith([])
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
  })

  it('can be used with the keyboard: Tab to a cell, Space ticks it', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    screen.getByRole('checkbox', { name: 'Monday morning' }).focus()
    await user.keyboard(' ')

    expect(onChange).toHaveBeenLastCalledWith(['mon_morning'])
  })
})

describe('AvailabilityView (listing page)', () => {
  it('says "Flexible" when nothing was ticked', () => {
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
