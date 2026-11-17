import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export interface SelectMenuOption {
  value: string
  label: string
  description?: string | null
}

interface SelectMenuProps {
  label: string
  placeholder: string
  options: SelectMenuOption[]
  value: string
  onChange: (value: string) => void
  hint?: ReactNode
  error?: string
  name?: string
  // Something extra in the label row, on the right (e.g. a "who can see it" picker).
  aside?: ReactNode
  // A small pill button whose label is only for screen readers (e.g. "Who can see your
  // semester"), for use inside another field's label row. The menu opens to the left.
  compact?: boolean
  valueIcon?: IconName // shown before the chosen value (compact only)
}

const TYPE_AHEAD_RESET_MS = 500

// Our own dropdown, so it looks the same in every browser and both themes, and can show a
// description under each option. It follows the WAI-ARIA "select-only combobox" pattern:
//   - the button has role="combobox"; the popup is a role="listbox" of role="option"s
//   - keyboard focus STAYS on the button; aria-activedescendant tells screen readers which
//     option is highlighted ("Databases, 2 of 13")
//   - keys: ↓/↑/Enter/Space open; ↓/↑ move; Home/End jump; Enter/Space choose;
//     Esc closes without changing; typing letters jumps to a matching option
export function SelectMenu({
  label,
  placeholder,
  options,
  value,
  onChange,
  hint,
  error,
  name,
  aside,
  compact = false,
  valueIcon,
}: SelectMenuProps) {
  const id = useId()
  const buttonId = `${id}-button`
  const listboxId = `${id}-listbox`
  const optionId = (index: number) => `${id}-option-${index}`

  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [openUpwards, setOpenUpwards] = useState(false)
  // Compact menus open towards the side of the button with more room, and are never wider
  // than that room (on a phone the pill can wrap to the left of a card, where opening
  // right-aligned pushed the list off the screen).
  const [side, setSide] = useState<{ start: boolean; room: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const typeAhead = useRef({ text: '', timer: 0 })

  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined

  // Close when the user clicks or taps anywhere outside.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // Keep the highlighted option visible while moving with the keyboard.
  useEffect(() => {
    if (open && activeIndex >= 0) {
      document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' })
    }
  }, [open, activeIndex, id])

  function openMenu(startIndex: number) {
    // Open upwards if there isn't room below (e.g. the field is near the bottom of a phone screen).
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) setOpenUpwards(window.innerHeight - rect.bottom < 280 && rect.top > window.innerHeight - rect.bottom)
    if (rect && compact) {
      const edge = 8 // keep the list off the very edge of the screen
      const roomRight = window.innerWidth - rect.left - edge
      const roomLeft = rect.right - edge
      setSide({ start: roomRight >= roomLeft, room: Math.max(roomRight, roomLeft) })
    }
    setActiveIndex(Math.max(0, Math.min(startIndex, options.length - 1)))
    setOpen(true)
  }

  function choose(index: number) {
    const option = options[index]
    if (option) onChange(option.value)
    setOpen(false)
  }

  // Typing "ph" jumps to "Physics". Typing the same letter again cycles through matches.
  function jumpTo(character: string) {
    window.clearTimeout(typeAhead.current.timer)
    typeAhead.current.text += character.toLowerCase()
    typeAhead.current.timer = window.setTimeout(() => (typeAhead.current.text = ''), TYPE_AHEAD_RESET_MS)

    const text = typeAhead.current.text
    const repeating = text.length > 1 && [...text].every((c) => c === text[0])
    const search = repeating ? text[0]! : text
    const from = open ? activeIndex : selectedIndex
    const order = [...options.keys()].map((i) => (from + 1 + i) % options.length)
    const start = repeating || text.length === 1 ? order : [from, ...order]
    const match = start.find((i) => options[i]?.label.toLowerCase().startsWith(search))
    if (match === undefined) return
    if (open) setActiveIndex(match)
    else openMenu(match)
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1
    const keys: Record<string, () => void> = open
      ? {
          ArrowDown: () => setActiveIndex((i) => Math.min(i + 1, last)),
          ArrowUp: () => setActiveIndex((i) => Math.max(i - 1, 0)),
          Home: () => setActiveIndex(0),
          End: () => setActiveIndex(last),
          PageDown: () => setActiveIndex((i) => Math.min(i + 10, last)),
          PageUp: () => setActiveIndex((i) => Math.max(i - 10, 0)),
          Enter: () => choose(activeIndex),
          ' ': () => choose(activeIndex),
          Escape: () => setOpen(false),
        }
      : {
          ArrowDown: () => openMenu(selectedIndex >= 0 ? selectedIndex : 0),
          ArrowUp: () => openMenu(selectedIndex >= 0 ? selectedIndex : last),
          Enter: () => openMenu(selectedIndex >= 0 ? selectedIndex : 0),
          ' ': () => openMenu(selectedIndex >= 0 ? selectedIndex : 0),
          Home: () => openMenu(0),
          End: () => openMenu(last),
        }

    if (event.key === 'Tab') {
      setOpen(false) // let focus move on as normal
      return
    }
    const action = keys[event.key]
    if (action) {
      event.preventDefault() // no page scrolling, no button "click" on Space/Enter
      action()
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      jumpTo(event.key)
    }
  }

  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined

  return (
    <div className={compact ? 'select-menu-field--compact' : 'field'}>
      {compact ? (
        <label className="visually-hidden" htmlFor={buttonId}>
          {label}
        </label>
      ) : (
        <div className="field__row">
          <label className="field__label" htmlFor={buttonId}>
            {label}
          </label>
          {aside}
        </div>
      )}
      {/* Hint before the control, like every other field (DESIGN.md §5). */}
      {hint && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <div ref={rootRef} className={`select-menu${compact ? ' select-menu--compact' : ''}${open ? ' is-open' : ''}`}>
        <button
          ref={buttonRef}
          id={buttonId}
          type="button"
          name={name}
          className="input select-menu__button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onClick={() => (open ? setOpen(false) : openMenu(selectedIndex >= 0 ? selectedIndex : 0))}
          onKeyDown={onKeyDown}
        >
          {compact && valueIcon && <Icon name={valueIcon} size={14} />}
          <span className={selected ? 'select-menu__value' : 'select-menu__placeholder'}>
            {selected ? selected.label : placeholder}
          </span>
          <Icon name="chevronDown" size={compact ? 14 : 18} className="select-menu__chevron" />
        </button>

        {/* Always in the page (hidden when closed) so aria-controls points at something real. */}
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className={`select-menu__list${openUpwards ? ' select-menu__list--up' : ''}${compact ? ' select-menu__list--end' : ''}${compact && side?.start ? ' select-menu__list--start' : ''}`}
          style={compact && side ? ({ '--menu-room': `${side.room}px` } as CSSProperties) : undefined}
          hidden={!open}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={optionId(index)}
              role="option"
              aria-selected={option.value === value}
              className={`select-menu__option${index === activeIndex ? ' is-active' : ''}`}
              // mousedown, not click: keeps focus on the button (no blur flicker)
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
              onMouseMove={() => index !== activeIndex && setActiveIndex(index)}
            >
              <span className="select-menu__option-text">
                <span className="select-menu__option-label">{option.label}</span>
                {option.description && <span className="select-menu__option-description">{option.description}</span>}
              </span>
              {option.value === value && <Icon name="check" size={16} className="select-menu__check" />}
            </li>
          ))}
        </ul>
      </div>
      {error && (
        <p className="field__error" id={`${id}-error`}>
          <Icon name="alert" size={16} style={{ marginTop: '0.15rem', flex: 'none' }} />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
