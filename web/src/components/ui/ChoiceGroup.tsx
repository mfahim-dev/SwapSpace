import { useId, type ReactNode, type Ref } from 'react'
import { Icon, type IconName } from './Icon'

export interface Choice {
  value: string
  label: string
  description?: string
  icon?: IconName
}

interface ChoiceGroupProps {
  legend: string
  hint?: ReactNode
  error?: string
  name: string
  choices: Choice[]
  // 'cards': big tiles with a description (e.g. listing type). 'chips': compact pills.
  variant?: 'cards' | 'chips'
  groupRef?: Ref<HTMLFieldSetElement>
  aside?: ReactNode // something extra on the legend's row, on the right
}

interface SingleProps extends ChoiceGroupProps {
  multiple?: false
  value: string
  onChange: (value: string) => void
}

interface MultipleProps extends ChoiceGroupProps {
  multiple: true
  value: string[]
  onChange: (value: string[]) => void
}

// A group of radio buttons (one choice) or checkboxes (several), drawn as cards or chips.
// They stay REAL inputs inside a <fieldset> with a <legend>, so keyboards (arrow keys for
// radios, Space for checkboxes) and screen readers ("Exchange modes, group, Swap,
// checkbox, checked") work without any extra ARIA.
export function ChoiceGroup(props: SingleProps | MultipleProps) {
  const { legend, hint, error, name, choices, variant = 'chips', groupRef, aside } = props
  const id = useId()
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined

  function isChecked(value: string) {
    return props.multiple ? props.value.includes(value) : props.value === value
  }

  function toggle(value: string, checked: boolean) {
    if (props.multiple) {
      // Keep the order of `choices`, not the order of clicks.
      const next = choices.map((c) => c.value).filter((v) => (v === value ? checked : props.value.includes(v)))
      props.onChange(next)
    } else if (checked) {
      props.onChange(value)
    }
  }

  return (
    <fieldset
      ref={groupRef}
      className={`choice-group choice-group--${variant}${aside ? ' choice-group--with-aside' : ''}`}
      aria-describedby={describedBy}
      data-invalid={error ? true : undefined}
    >
      {/* With an extra control on the label's row, the legend stays for screen readers and a
          plain row shows the label beside the control (a legend can't share a row reliably). */}
      <legend className={aside ? 'visually-hidden' : 'field__label'}>{legend}</legend>
      {aside && (
        <div className="field__row choice-group__head">
          <span className="field__label" aria-hidden="true">
            {legend}
          </span>
          {aside}
        </div>
      )}
      {hint && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <div className="choice-group__options">
        {choices.map((choice) => (
          <label key={choice.value} className="choice">
            <input
              type={props.multiple ? 'checkbox' : 'radio'}
              name={name}
              value={choice.value}
              checked={isChecked(choice.value)}
              onChange={(event) => toggle(choice.value, event.target.checked)}
            />
            <span className="choice__box">
              {choice.icon && (
                <span className="choice__icon">
                  <Icon name={choice.icon} size={variant === 'cards' ? 22 : 16} />
                </span>
              )}
              <span className="choice__text">
                <span className="choice__label">{choice.label}</span>
                {variant === 'cards' && choice.description && (
                  <span className="choice__description">{choice.description}</span>
                )}
              </span>
              <span className="choice__check" aria-hidden="true">
                <Icon name="check" size={14} />
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p className="field__error" id={`${id}-error`}>
          <Icon name="alert" size={16} style={{ marginTop: '0.15rem', flex: 'none' }} />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  )
}
