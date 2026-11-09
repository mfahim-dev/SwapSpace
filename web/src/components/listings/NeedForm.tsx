import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import type { ListingMeta } from '../../api/listings'
import { validationIssues } from '../../api/me'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { Counter } from '../ui/Counter'
import { Alert, Spinner } from '../ui/Feedback'
import { TextAreaField, TextField } from '../ui/FormFields'
import { Icon } from '../ui/Icon'
import { SelectMenu } from '../ui/SelectMenu'
import { AvailabilityGrid } from './AvailabilityGrid'
import { typeIcon } from './listingDisplay'
import { NeedCard } from './NeedCard'
import { EMPTY_NEED_FORM, type NeedFormValues } from './needFormValues'

type FieldName = keyof NeedFormValues
type FieldErrors = Partial<Record<FieldName, string>>
const FIELD_NAMES = Object.keys(EMPTY_NEED_FORM) as FieldName[]
type SubmitState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: ReactNode }

interface NeedFormProps {
  mode: 'create' | 'edit'
  meta: ListingMeta
  initialValues: NeedFormValues
  ownerName: string | null
  submitLabel: string
  cancelTo: string
  onSubmit: (values: NeedFormValues) => Promise<void> // throws ApiError on failure
}

const same = (a: NeedFormValues, b: NeedFormValues) =>
  FIELD_NAMES.every((n) => JSON.stringify(a[n]) === JSON.stringify(b[n]))

// "Ask for something". Same patterns as ListingForm: rules from GET /listing-options, the
// API's messages next to the right field, focus on the first problem, live preview.
export function NeedForm({ mode, meta, initialValues, ownerName, submitLabel, cancelTo, onSubmit }: NeedFormProps) {
  const { categories, options } = meta
  const { limits } = options
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'idle' })
  const [previewDate] = useState(() => new Date().toISOString())
  const formRef = useRef<HTMLFormElement>(null)
  const focusFirstError = useRef(false)
  const dirty = !same(values, initialValues)

  useEffect(() => {
    if (!dirty || submit.kind === 'saving') return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, submit.kind])

  useEffect(() => {
    if (!focusFirstError.current) return
    focusFirstError.current = false
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], fieldset[data-invalid] input')?.focus()
  }, [errors])

  // Modes allowed for ANY of the chosen types (the API's rule for needs).
  const allowedFor = (types: string[]) =>
    new Set(options.types.filter((t) => types.includes(t.value)).flatMap((t) => t.allowedExchangeModes))
  const allowed = allowedFor(values.desiredTypes)
  const modeChoices = options.exchangeModes.filter((m) => allowed.has(m.value))

  function update<K extends FieldName>(name: K, value: NeedFormValues[K]) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
    if (submit.kind === 'error') setSubmit({ kind: 'idle' })
  }

  function changeTypes(desiredTypes: string[]) {
    const stillAllowed = allowedFor(desiredTypes)
    setValues((current) => ({
      ...current,
      desiredTypes,
      acceptableModes: current.acceptableModes.filter((m) => stillAllowed.has(m)),
    }))
    setErrors((current) => ({ ...current, desiredTypes: undefined, acceptableModes: undefined }))
  }

  function missingFields(): FieldErrors {
    const missing: FieldErrors = {}
    if (!values.title.trim()) missing.title = 'Add a title'
    if (!values.categoryId) missing.categoryId = 'Choose a category'
    if (!values.description.trim()) missing.description = 'Add a description'
    if (values.desiredTypes.length === 0) missing.desiredTypes = 'Choose at least one kind of offer that would help'
    else if (values.acceptableModes.length === 0) missing.acceptableModes = 'Choose at least one way to exchange'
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

  const category = categories.find((c) => c.id === values.categoryId) ?? null
  const saving = submit.kind === 'saving'

  return (
    <div className="editor-layout">
      <div className="card">
        {submit.kind === 'error' && (
          <Alert tone="error" title={mode === 'create' ? "Couldn't post your need" : "Couldn't save your changes"}>
            <p>{submit.message}</p>
          </Alert>
        )}

        <form ref={formRef} className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <TextField
            label="What are you looking for?"
            name="title"
            placeholder="e.g. Need help with SQL joins"
            hint={`${limits.titleMin}–${limits.titleMax} characters.`}
            aside={<Counter length={values.title.trim().length} limit={limits.titleMax} />}
            value={values.title}
            onChange={(e) => update('title', e.target.value)}
            error={errors.title}
          />

          <SelectMenu
            label="Category"
            name="categoryId"
            placeholder="Choose a category"
            options={[
              ...categories.map((c) => ({ value: c.id, label: c.name, description: c.description })),
              ...(values.categoryId && !category
                ? [{ value: values.categoryId, label: 'Current category (no longer offered)', description: null }]
                : []),
            ]}
            value={values.categoryId}
            onChange={(categoryId) => update('categoryId', categoryId)}
            error={errors.categoryId}
            hint={category?.description ?? "Pick the subject it's for. Each option says what belongs there."}
          />

          <TextAreaField
            label="Details"
            name="description"
            rows={5}
            placeholder="What exactly do you need, and by when? e.g. quiz on Thursday, chapter 7."
            hint="Don't include your phone number or other contact details. You can share them once an exchange is agreed."
            aside={<Counter length={values.description.trim().length} limit={limits.descriptionMax} />}
            value={values.description}
            onChange={(e) => update('description', e.target.value)}
            error={errors.description}
          />

          <ChoiceGroup
            legend="What kind of offer would help?"
            hint="Choose all that would work, e.g. a textbook or someone's notes."
            name="desiredTypes"
            variant="cards"
            multiple
            choices={options.types.map((t) => ({
              value: t.value,
              label: t.label,
              description: t.description,
              icon: typeIcon(t.value),
            }))}
            value={values.desiredTypes}
            onChange={changeTypes}
            error={errors.desiredTypes}
          />

          {values.desiredTypes.length > 0 ? (
            <ChoiceGroup
              legend="How would you like to exchange?"
              hint="Choose all that work for you."
              name="acceptableModes"
              variant="cards"
              multiple
              choices={modeChoices.map((m) => ({ value: m.value, label: m.label, description: m.description }))}
              value={values.acceptableModes}
              onChange={(modes) => update('acceptableModes', modes)}
              error={errors.acceptableModes}
            />
          ) : (
            <p className="hint-box">
              <Icon name="info" size={18} />
              Choose what kind of offer would help first. Then you can pick how to exchange.
            </p>
          )}

          <AvailabilityGrid
            legend="When are you usually free to meet? (optional)"
            hint="Tick the times you're usually free. Tap a day or a time of day to fill the whole row or column."
            options={options}
            value={values.availability}
            onChange={(availability) => update('availability', availability)}
            error={errors.availability}
          />

          <div className="form-actions">
            <button type="submit" className="button" disabled={saving || (mode === 'edit' && !dirty)}>
              {saving ? (
                <>
                  <Spinner /> {mode === 'create' ? 'Posting…' : 'Saving…'}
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

      <aside className="editor-aside" aria-labelledby="need-preview-heading">
        <h2 id="need-preview-heading" className="editor-aside__label">
          Preview: how others will see it
        </h2>
        <NeedCard
          options={options}
          need={{
            title: values.title.trim() || 'What you are looking for',
            description: values.description.trim() || 'Your details will appear here.',
            category,
            desiredTypes: values.desiredTypes,
            acceptableModes: values.acceptableModes,
            status: 'open',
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
