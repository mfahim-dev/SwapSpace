import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SelectMenu, type SelectMenuOption } from './SelectMenu'

const OPTIONS: SelectMenuOption[] = [
  { value: 'prog', label: 'Programming & Software', description: 'Coding help, software projects' },
  { value: 'db', label: 'Databases', description: 'SQL, database design' },
  { value: 'phys', label: 'Physics', description: 'Applied physics, lab work' },
  { value: 'gen', label: 'General & Other', description: 'Calculators, stationery, lab coats' },
]

// A parent that owns the value, like a real form.
function Harness({
  onChange = vi.fn(),
  error,
  initial = '',
}: {
  onChange?: (v: string) => void
  error?: string
  initial?: string
}) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <SelectMenu
        label="Category"
        placeholder="Choose a category"
        options={OPTIONS}
        value={value}
        error={error}
        hint="Pick a subject."
        onChange={(v) => {
          setValue(v)
          onChange(v)
        }}
      />
      <button type="button">Outside</button>
    </>
  )
}

const combobox = () => screen.getByRole('combobox', { name: 'Category' })

describe('SelectMenu', () => {
  it('shows the placeholder, closed, labelled by its label', () => {
    render(<Harness />)

    expect(combobox()).toHaveTextContent('Choose a category')
    expect(combobox()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument() // hidden while closed
    expect(combobox()).toHaveAccessibleDescription('Pick a subject.')
  })

  it('opens on click, shows each option with its description, and picks one', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await user.click(combobox())
    expect(combobox()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('option')).toHaveLength(4)
    expect(screen.getByRole('option', { name: /General & Other/ })).toHaveTextContent(
      'Calculators, stationery, lab coats',
    )

    await user.click(screen.getByRole('option', { name: /Databases/ }))

    expect(onChange).toHaveBeenCalledWith('db')
    expect(combobox()).toHaveTextContent('Databases')
    expect(combobox()).toHaveAttribute('aria-expanded', 'false')
    expect(combobox()).toHaveFocus() // focus never leaves the field
  })

  it('marks the chosen option as selected when reopened', async () => {
    const user = userEvent.setup()
    render(<Harness initial="phys" />)

    await user.click(combobox())

    expect(screen.getByRole('option', { name: /Physics/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('option', { name: /Databases/ })).toHaveAttribute('aria-selected', 'false')
    // The highlighted option starts on the current value and is announced via aria-activedescendant.
    expect(combobox().getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: /Physics/ }).id)
  })

  it('works with the keyboard alone: ↓ opens, ↓ moves, Enter chooses', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await user.tab()
    expect(combobox()).toHaveFocus()
    await user.keyboard('{ArrowDown}') // opens on the first option
    await user.keyboard('{ArrowDown}{ArrowDown}') // Databases, Physics
    await user.keyboard('{Enter}')

    expect(onChange).toHaveBeenCalledWith('phys')
    expect(combobox()).toHaveAttribute('aria-expanded', 'false')
  })

  it("jumps with Home/End and doesn't go past the ends", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    combobox().focus()
    await user.keyboard('{End}{ArrowDown}{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('gen')

    await user.keyboard('{Home}{ArrowUp}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('prog')
  })

  it('closes with Escape without changing the value', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} initial="db" />)

    combobox().focus()
    await user.keyboard('{ArrowDown}{ArrowDown}{Escape}')

    expect(combobox()).toHaveAttribute('aria-expanded', 'false')
    expect(combobox()).toHaveTextContent('Databases')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('jumps to an option by typing its first letters', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    combobox().focus()
    await user.keyboard('ph') // opens on "Physics"
    await user.keyboard('{Enter}')

    expect(onChange).toHaveBeenCalledWith('phys')
  })

  it('closes when clicking outside', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(combobox())
    await user.click(screen.getByRole('button', { name: 'Outside' }))

    expect(combobox()).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows an error that is linked to the field and marks it invalid', () => {
    render(<Harness error="Choose a category" />)

    expect(combobox()).toHaveAttribute('aria-invalid', 'true')
    expect(combobox()).toHaveAccessibleDescription('Pick a subject. Choose a category')
  })
})

describe('SelectMenu (compact) on a narrow screen', () => {
  // The pill wrapped to the LEFT edge of a card (as on a 390px phone): opening right-aligned
  // pushed the list 75px off the screen.
  function openAt(left: number, right: number) {
    vi.stubGlobal('innerWidth', 390)
    render(
      <SelectMenu
        compact
        label="Who can see these details"
        placeholder="Choose"
        options={OPTIONS}
        value="db"
        onChange={vi.fn()}
      />,
    )
    const button = screen.getByRole('combobox', { name: /Who can see these details/ })
    button.getBoundingClientRect = () => ({
      left,
      right,
      top: 100,
      bottom: 136,
      width: right - left,
      height: 36,
      x: left,
      y: 100,
      toJSON: () => ({}),
    })
    return { button, list: () => screen.getByRole('listbox', { hidden: true }) }
  }

  it('opens towards the side with more room and never wider than that room', async () => {
    const { button, list } = openAt(37, 245)
    await userEvent.click(button)
    expect(list()).toHaveClass('select-menu__list--start')
    expect(list().style.getPropertyValue('--menu-room')).toBe(`${390 - 37 - 8}px`)
    vi.unstubAllGlobals()
  })

  it('keeps the usual right alignment when the pill sits at the right', async () => {
    const { button, list } = openAt(230, 358)
    await userEvent.click(button)
    expect(list()).not.toHaveClass('select-menu__list--start')
    vi.unstubAllGlobals()
  })
})
