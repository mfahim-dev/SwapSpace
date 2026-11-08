import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import type { ListingMeta } from '../../api/listings'
import { validationIssues } from '../../api/me'
import { Alert, Spinner } from '../ui/Feedback'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { CheckboxField, TextAreaField, TextField } from '../ui/FormFields'
import { Icon } from '../ui/Icon'
import { SelectMenu } from '../ui/SelectMenu'
import { AvailabilityGrid } from './AvailabilityGrid'
import { ListingCard } from './ListingCard'
import { typeIcon } from './listingDisplay'
import { EMPTY_LISTING_FORM, type ListingFormValues } from './listingFormValues'

type FieldName = keyof ListingFormValues
type FieldErrors = Partial<Record<FieldName, string>>
const FIELD_NAMES = Object.keys(EMPTY_LISTING_FORM) as FieldName[]

interface ListingFormProps {
  mode: 'create' | 'edit'
  meta: ListingMeta
  initialValues: ListingFormValues
  ownerName: string | null // for the preview
  submitLabel: string
  cancelTo: string
  // Throws ApiError on failure; the form shows the API's messages next to the fields.
  onSubmit: (values: ListingFormValues) => Promise<void>
}

type SubmitState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: ReactNode }

function Counter({ length, limit }: { length: number; limit: number }) {
  const over = length > limit
  return (
    <span className={`small ${over ? 'error-text' : 'muted'}`} aria-live={over ? 'polite' : 'off'}>
      {length}/{limit}
      {over && <span className="visually-hidden"> characters, too long</span>}
    </span>
  )
}

function sameValues(a: ListingFormValues, b: ListingFormValues): boolean {
  return FIELD_NAMES.every((name) => JSON.stringify(a[name]) === JSON.stringify(b[name]))
}

export function ListingForm({
  mode,
  meta,
  initialValues,
  ownerName,
  submitLabel,
  cancelTo,
  onSubmit,
}: ListingFormProps) {
  const { categories, options } = meta
  const { limits } = options
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'idle' })
  const formRef = useRef<HTMLFormElement>(null)
  const focusFirstError = useRef(false)
  // The preview's "Posted" date: fixed once, not recalculated on every keystroke.
  const [previewDate] = useState(() => new Date().toISOString())

  // The rules for the chosen type come from the API (GET /listing-options).
  const typeRule = options.types.find((t) => t.value === values.type)
  const dirty = !sameValues(values, initialValues)

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    if (!dirty || submit.kind === 'saving') return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, submit.kind])

  // After errors appear, move keyboard focus to the first problem (WCAG: error identification).
  useEffect(() => {
    if (!focusFirstError.current) return
    focusFirstError.current = false
    const target = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"], fieldset[data-invalid] input',
    )
    target?.focus()
  }, [errors])

  function update<K extends FieldName>(name: K, value: ListingFormValues[K]) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
    if (submit.kind === 'error') setSubmit({ kind: 'idle' })
  }

  // Changing the type keeps only what still fits the new type's rules (from the API),
  // so the user never submits e.g. "lend" for a skill by accident.
  function changeType(type: string) {
    const rule = options.types.find((t) => t.value === type)
    setValues((current) => ({
      ...current,
      type,
      exchangeModes: current.exchangeModes.filter((m) => rule?.allowedExchangeModes.includes(m)),
      condition: rule?.requiresCondition ? current.condition : '',
      rightsDeclaration: rule?.requiresRightsDeclaration ? current.rightsDeclaration : false,
    }))
    setErrors({})
  }

  // Quick "did you fill everything in?" check, using the API's rules for the chosen type.
  // Lengths and formats are left to the API, whose messages are shown as they are.
  function missingFields(): FieldErrors {
    const missing: FieldErrors = {}
    if (!values.type) missing.type = "Choose what you're offering"
    if (!values.title.trim()) missing.title = 'Add a title'
    if (!values.categoryId) missing.categoryId = 'Choose a category'
    if (!values.description.trim()) missing.description = 'Add a description'
    if (typeRule && values.exchangeModes.length === 0) missing.exchangeModes = 'Choose at least one way to exchange'
    if (typeRule?.requiresCondition && !values.condition) missing.condition = "Choose the item's condition"
    if (mode === 'create' && typeRule?.requiresRightsDeclaration && !values.rightsDeclaration) {
      missing.rightsDeclaration = 'Confirm these are your own materials or that you have the right to share them'
    }
    return missing
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submit.kind === 'saving') return

    const missing = missingFields()
    if (Object.keys(missing).length > 0) {
      focusFirstError.current = true
      setErrors(missing)
      return
    }

    setErrors({})
    setSubmit({ kind: 'saving' })
    try {
      await onSubmit(values)
      setSubmit({ kind: 'idle' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const fieldErrors: FieldErrors = {}
        const other: string[] = []
        for (const issue of validationIssues(err.details)) {
          // "exchangeModes.0" -> "exchangeModes"
          const name = issue.field?.split('.')[0] as FieldName | undefined
          if (name && FIELD_NAMES.includes(name)) fieldErrors[name] ??= issue.message
          else other.push(issue.message)
        }
        focusFirstError.current = true
        setErrors(fieldErrors)
        setSubmit(other.length > 0 ? { kind: 'error', message: other.join(' ') } : { kind: 'idle' })
        return
      }
      if (err instanceof ApiError && err.code === 'PROFILE_INCOMPLETE') {
        setSubmit({
          kind: 'error',
          message: (
            <>
              {err.message}. <Link to="/profile">Go to your profile</Link>
            </>
          ),
        })
        return
      }
      setSubmit({
        kind: 'error',
        message: err instanceof ApiError ? err.message : 'Something went wrong. Please try again.',
      })
    }
  }

  const allowedModes = typeRule
    ? options.exchangeModes.filter((m) => typeRule.allowedExchangeModes.includes(m.value))
    : []
  const category = categories.find((c) => c.id === values.categoryId) ?? null
  const saving = submit.kind === 'saving'

  return (
    <div className="editor-layout">
      <div className="card card--elevated">
        {submit.kind === 'error' && (
          <Alert tone="error" title={mode === 'create' ? "Couldn't publish your listing" : "Couldn't save your changes"}>
            <p>{submit.message}</p>
          </Alert>
        )}

        <form ref={formRef} className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
          {mode === 'create' ? (
            <ChoiceGroup
              legend="What are you offering?"
              name="type"
              variant="cards"
              choices={options.types.map((t) => ({
                value: t.value,
                label: t.label,
                description: t.description,
                icon: typeIcon(t.value),
              }))}
              value={values.type}
              onChange={changeType}
              error={errors.type}
            />
          ) : (
            <div className="field">
              <span className="field__label">Type</span>
              <p className="locked-value">
                <Icon name={typeIcon(values.type)} size={18} />
                {typeRule?.label ?? values.type}
                <span className="small muted">
                  <Icon name="lock" size={14} /> Can't be changed. To offer something different, archive this
                  listing and create a new one.
                </span>
              </p>
            </div>
          )}

          <TextField
            label="Title"
            name="title"
            placeholder="e.g. SQL help for beginners"
            hint={`${limits.titleMin}–${limits.titleMax} characters. Say what it is, not how good it is.`}
            aside={<Counter length={values.title.trim().length} limit={limits.titleMax} />}
            value={values.title}
            onChange={(e) => update('title', e.target.value)}
            error={errors.title}
          />

          {/* Categories are SUBJECTS (shared with needs, used for matching), so each option
              shows the API's description, e.g. "General & Other: Calculators, stationery…".
              That answers "where does my calculator go?" without hard-coding anything. */}
          <SelectMenu
            label="Category"
            name="categoryId"
            placeholder="Choose a category"
            options={[
              ...categories.map((c) => ({ value: c.id, label: c.name, description: c.description })),
              // Editing a listing whose category an admin has since hidden: keep showing it.
              ...(values.categoryId && !category
                ? [{ value: values.categoryId, label: 'Current category (no longer offered)', description: null }]
                : []),
            ]}
            value={values.categoryId}
            onChange={(categoryId) => update('categoryId', categoryId)}
            error={errors.categoryId}
            hint={
              category?.description ??
              "Pick the subject it's most useful for. Each option says what belongs there."
            }
          />

          <TextAreaField
            label="Description"
            name="description"
            rows={6}
            placeholder="What exactly is it? Edition, topics you can help with, anything someone should know before asking."
            hint="Don't include your phone number or other contact details. You can share them once an exchange is agreed."
            aside={<Counter length={values.description.trim().length} limit={limits.descriptionMax} />}
            value={values.description}
            onChange={(e) => update('description', e.target.value)}
            error={errors.description}
          />

          {typeRule ? (
            <>
              <ChoiceGroup
                legend="How would you like to exchange?"
                hint="Choose all that work for you."
                name="exchangeModes"
                variant="cards"
                multiple
                choices={allowedModes.map((m) => ({ value: m.value, label: m.label, description: m.description }))}
                value={values.exchangeModes}
                onChange={(modes) => update('exchangeModes', modes)}
                error={errors.exchangeModes}
              />

              {typeRule.requiresCondition && (
                <ChoiceGroup
                  legend="Condition"
                  name="condition"
                  choices={options.conditions.map((c) => ({ value: c.value, label: c.label }))}
                  value={values.condition}
                  onChange={(condition) => update('condition', condition)}
                  error={errors.condition}
                  hint={options.conditions.find((c) => c.value === values.condition)?.description}
                />
              )}

              <AvailabilityGrid
                legend="When are you usually free to meet? (optional)"
                hint="Tick the times you're usually free, like your timetable. Tap a day or a time of day to fill the whole row or column. It's a rough guide: you'll agree an exact time for each exchange."
                options={options}
                value={values.availability}
                onChange={(availability) => update('availability', availability)}
                error={errors.availability}
              />

              {typeRule.requiresRightsDeclaration && mode === 'create' && (
                <CheckboxField
                  name="rightsDeclaration"
                  checked={values.rightsDeclaration}
                  onChange={(e) => update('rightsDeclaration', e.target.checked)}
                  error={errors.rightsDeclaration}
                  label={
                    <>
                      <strong>These are my own notes or materials, or I have the right to share them.</strong>{' '}
                      <span className="muted">No pirated books or copyrighted course material.</span>
                    </>
                  }
                />
              )}
              {typeRule.requiresRightsDeclaration && mode === 'edit' && (
                <p className="small muted">
                  <Icon name="shield" size={14} /> You confirmed you have the right to share these materials.
                </p>
              )}
            </>
          ) : (
            <p className="hint-box">
              <Icon name="info" size={18} />
              Choose what you're offering first. Then you can pick how to exchange it.
            </p>
          )}

          <div className="form-actions">
            <button type="submit" className="button" disabled={saving || (mode === 'edit' && !dirty)}>
              {saving ? (
                <>
                  <Spinner /> {mode === 'create' ? 'Publishing…' : 'Saving…'}
                </>
              ) : (
                submitLabel
              )}
            </button>
            <Link to={cancelTo} className="button button--secondary">
              Cancel
            </Link>
            {mode === 'edit' && dirty && !saving && <span className="small muted">You have unsaved changes.</span>}
          </div>
        </form>
      </div>

      <aside className="editor-aside" aria-labelledby="listing-preview-heading">
        <h2 id="listing-preview-heading" className="editor-aside__label">
          Preview: how others will see it
        </h2>
        <ListingCard
          options={options}
          headingLevel="h3"
          listing={{
            type: values.type,
            title: values.title.trim() || 'Your title',
            description: values.description.trim() || 'Your description will appear here.',
            category,
            exchangeModes: values.exchangeModes,
            condition: values.condition || null,
            status: 'active',
            owner: { id: '', displayName: ownerName },
            createdAt: previewDate,
          }}
        />
        <p className="editor-aside__note small">
          <Icon name="shield" size={16} />
          Other students see your display name, never your email.
        </p>
      </aside>
    </div>
  )
}
