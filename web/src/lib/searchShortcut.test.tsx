import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { isTypingTarget, setSearchShortcutEnabled, useSearchShortcutEnabled, useSlashFocuses } from './searchShortcut'

function Harness() {
  const ref = useRef<HTMLInputElement>(null)
  const enabled = useSearchShortcutEnabled()
  useSlashFocuses(ref, enabled)
  return (
    <>
      <input aria-label="Search" ref={ref} />
      <textarea aria-label="Note" />
      <button type="button">Other</button>
    </>
  )
}

beforeEach(() => localStorage.clear())

describe('"/" search shortcut', () => {
  it('focuses search from anywhere that is not a text field, without typing the slash', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    screen.getByRole('button', { name: 'Other' }).focus()

    await user.keyboard('/')

    expect(screen.getByLabelText('Search')).toHaveFocus()
    expect(screen.getByLabelText('Search')).toHaveValue('')
  })

  it('types a normal slash while you are writing somewhere else', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByLabelText('Note'))
    await user.keyboard('a/b')

    expect(screen.getByLabelText('Note')).toHaveValue('a/b')
    expect(screen.getByLabelText('Note')).toHaveFocus()
  })

  it('ignores "/" with Ctrl, Cmd or Alt', () => {
    render(<Harness />)
    screen.getByRole('button', { name: 'Other' }).focus()

    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      fireEvent.keyDown(document.activeElement!, { key: '/', ...modifier })
    }

    expect(screen.getByRole('button', { name: 'Other' })).toHaveFocus()
  })

  it('can be turned off (WCAG 2.1.4), and the setting is remembered', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    screen.getByRole('button', { name: 'Other' }).focus()

    setSearchShortcutEnabled(false)
    await user.keyboard('/')

    expect(screen.getByRole('button', { name: 'Other' })).toHaveFocus()
    expect(localStorage.getItem('swapspace-search-shortcut')).toBe('off')
  })

  it('knows which elements take text', () => {
    const input = document.createElement('input')
    const checkbox = Object.assign(document.createElement('input'), { type: 'checkbox' })
    const combobox = document.createElement('div')
    combobox.setAttribute('role', 'combobox')
    expect(isTypingTarget(input)).toBe(true)
    expect(isTypingTarget(checkbox)).toBe(false)
    expect(isTypingTarget(combobox)).toBe(true)
    expect(isTypingTarget(document.createElement('button'))).toBe(false)
  })
})
