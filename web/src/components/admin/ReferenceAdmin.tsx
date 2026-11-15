import { useState, type ReactNode } from 'react'
import { Spinner } from '../ui/Feedback'
import { FormDialog } from '../ui/FormDialog'
import { TextAreaField, TextField } from '../ui/FormFields'
import { Icon, type IconName } from '../ui/Icon'
import { EmptyState, ErrorState } from '../ui/StateMessage'
import { errorMessage } from '../../lib/errorMessage'
import { fieldErrorsOf } from '../../lib/fieldErrors'
import { useLoader } from '../../lib/useLoader'

// ADM-02 Categories and ADM-03 Campus spots: reference data an admin adds, edits, hides and
// shows again. Never deleted (posts and exchanges point to them), so the list says how many
// do. Both pages are this component with a small config.

export interface ReferenceItem {
  id: string
  name: string
  description: string | null
  isActive: boolean
  sortOrder: number
}

export interface ReferenceInput {
  slug?: string
  name?: string
  description?: string | null
  sortOrder?: number
  isActive?: boolean
  note?: string
}

export interface ReferenceConfig<T extends ReferenceItem> {
  noun: string // "category", "campus spot"
  icon: IconName // shown in each row's icon tile
  loadKey: string
  load: () => Promise<{ items: T[] }>
  create: (input: ReferenceInput & { name: string }) => Promise<T>
  update: (id: string, input: ReferenceInput) => Promise<T>
  usage: (item: T) => string // "4 listings · 1 need"
  hasSlug: boolean // categories: a URL key, set once
  slugOf?: (item: T) => string
  // The set-once key's wording (default: categories' "Link key"). Programmes call it "Code".
  keyLabel?: string
  keyHint?: string
  hasDescription?: boolean // default true
  hideEffect: string // what hiding does, in plain words
  emptyText: ReactNode
}

type Dialog<T> = { kind: 'add' } | { kind: 'edit'; item: T } | { kind: 'toggle'; item: T }

const FIELDS = ['slug', 'code', 'name', 'description', 'sortOrder', 'note'] as const
type Field = (typeof FIELDS)[number]

export function ReferenceAdmin<T extends ReferenceItem>({ config }: { config: ReferenceConfig<T> }) {
  const { state, reload, setData } = useLoader(config.loadKey, config.load)
  const [dialog, setDialog] = useState<Dialog<T> | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const Noun = config.noun.charAt(0).toUpperCase() + config.noun.slice(1)

  function saved(item: T, message: string) {
    if (state.status === 'ready') {
      const exists = state.data.items.some((i) => i.id === item.id)
      const items = exists ? state.data.items.map((i) => (i.id === item.id ? item : i)) : [...state.data.items, item]
      items.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      setData({ items })
    }
    setDialog(null)
    setAnnouncement(message)
  }

  return (
    <>
      <div className="admin-toolbar">
        <button type="button" className="button" onClick={() => setDialog({ kind: 'add' })}>
          <Icon name="plus" size={18} /> Add {config.noun}
        </button>
      </div>

      <div role="status" className={announcement ? 'status-line status-line--success exchange-status-line' : undefined}>
        {announcement && (
          <>
            <Icon name="checkCircle" size={18} />
            <span>{announcement}</span>
          </>
        )}
      </div>

      {state.status === 'loading' && (
        <p className="loading-inline" role="status">
          <Spinner /> Loading…
        </p>
      )}
      {state.status === 'error' && (
        <ErrorState title={`We couldn't load the ${config.noun} list`} error={state.error} onRetry={reload} />
      )}
      {state.status === 'ready' &&
        (state.data.items.length === 0 ? (
          <EmptyState icon="list" title={`No ${config.noun === 'category' ? 'categories' : `${config.noun}s`} yet`}>
            {config.emptyText}
          </EmptyState>
        ) : (
          <ul className="admin-list">
            {state.data.items.map((item) => (
              <li key={item.id}>
                <article className={`card admin-row${item.isActive ? '' : ' admin-row--hidden'}`}>
                  <span className="row-icon admin-row__lead" aria-hidden="true">
                    <Icon name={config.icon} size={22} />
                  </span>
                  <div className="admin-row__main">
                    <h2 className="admin-row__title">{item.name}</h2>
                    {config.hasSlug && config.slugOf && (
                      <p className="small muted">
                        {config.keyLabel ?? 'Link key'}: <code>{config.slugOf(item)}</code>
                      </p>
                    )}
                    {item.description && <p className="small admin-row__description">{item.description}</p>}
                    <div className="admin-row__meta">
                      {!item.isActive && <span className="badge badge--neutral">Hidden</span>}
                      <span className="small muted">
                        {config.usage(item)} · Order {item.sortOrder}
                      </span>
                    </div>
                  </div>
                  <div className="admin-row__actions">
                    <button
                      type="button"
                      className="button button--secondary button--sm"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => setDialog({ kind: 'edit', item })}
                    >
                      <Icon name="edit" size={16} /> Edit
                    </button>
                    <button
                      type="button"
                      className="button button--secondary button--sm"
                      aria-label={`${item.isActive ? 'Hide' : 'Show'} ${item.name}`}
                      onClick={() => setDialog({ kind: 'toggle', item })}
                    >
                      {item.isActive ? 'Hide' : 'Show again'}
                    </button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ))}

      <ReferenceDialog dialog={dialog} config={config} Noun={Noun} onClose={() => setDialog(null)} onSaved={saved} />
    </>
  )
}

function ReferenceDialog<T extends ReferenceItem>({
  dialog,
  config,
  Noun,
  onClose,
  onSaved,
}: {
  dialog: Dialog<T> | null
  config: ReferenceConfig<T>
  Noun: string
  onClose: () => void
  onSaved: (item: T, message: string) => void
}) {
  const [values, setValues] = useState({ slug: '', name: '', description: '', sortOrder: '0', note: '' })
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [openFor, setOpenFor] = useState<string | null>(null)

  // Fresh values each time a dialog opens: empty to add, the item's values to edit.
  const key = dialog ? `${dialog.kind}:${dialog.kind === 'add' ? '' : dialog.item.id}` : null
  if (key !== openFor) {
    setOpenFor(key)
    const item = dialog && dialog.kind !== 'add' ? dialog.item : null
    setValues({
      slug: '',
      name: item?.name ?? '',
      description: item?.description ?? '',
      sortOrder: String(item?.sortOrder ?? 0),
      note: '',
    })
    setErrors({})
    setError(null)
  }

  const set = (field: keyof typeof values) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    if (field !== 'note' && errors[field as Field]) setErrors((e) => ({ ...e, [field]: undefined }))
    if (field === 'slug' && errors.code) setErrors((e) => ({ ...e, code: undefined })) // the API calls it "code"
  }

  async function submit() {
    if (!dialog) return
    setBusy(true)
    setError(null)
    const note = values.note.trim() || undefined
    try {
      if (dialog.kind === 'toggle') {
        const item = await config.update(dialog.item.id, { isActive: !dialog.item.isActive, note })
        onSaved(item, `${item.name} is ${item.isActive ? 'shown again' : 'hidden'}.`)
        return
      }
      const order = Number.parseInt(values.sortOrder, 10)
      const fields = {
        name: values.name,
        ...(config.hasDescription === false
          ? {}
          : { description: values.description.trim() || (dialog.kind === 'edit' ? null : undefined) }),
        sortOrder: Number.isNaN(order) ? undefined : order,
        note,
      }
      if (dialog.kind === 'add') {
        const item = await config.create({ ...fields, ...(config.hasSlug ? { slug: values.slug.trim() } : {}) })
        onSaved(item, `Added ${item.name}.`)
      } else {
        const item = await config.update(dialog.item.id, fields)
        onSaved(item, `Saved ${item.name}.`)
      }
    } catch (err) {
      const fields = fieldErrorsOf(err, FIELDS)
      if (fields) setErrors(fields)
      else setError(errorMessage(err)) // e.g. "A category with this name or slug already exists"
    } finally {
      setBusy(false)
    }
  }

  if (!dialog) {
    return (
      <FormDialog open={false} title="" submitLabel="" busy={false} onSubmit={() => {}} onClose={onClose}>
        {null}
      </FormDialog>
    )
  }

  const noteField = (
    <TextAreaField
      label="Note (optional)"
      hint="For the audit log: why the change."
      value={values.note}
      rows={2}
      error={errors.note}
      onChange={(event) => set('note')(event.target.value)}
    />
  )

  if (dialog.kind === 'toggle') {
    const hiding = dialog.item.isActive
    return (
      <FormDialog
        open
        title={`${hiding ? 'Hide' : 'Show'} “${dialog.item.name}”?`}
        description={
          <p>{hiding ? config.hideEffect : `Students can choose it again. ${config.usage(dialog.item)}.`}</p>
        }
        submitLabel={hiding ? `Hide ${config.noun}` : `Show ${config.noun}`}
        busy={busy}
        error={error}
        onSubmit={() => void submit()}
        onClose={onClose}
      >
        {noteField}
      </FormDialog>
    )
  }

  return (
    <FormDialog
      open
      title={dialog.kind === 'add' ? `Add a ${config.noun}` : `Edit “${dialog.item.name}”`}
      submitLabel={dialog.kind === 'add' ? `Add ${config.noun}` : 'Save changes'}
      busy={busy}
      error={error}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <TextField label="Name" value={values.name} error={errors.name} onChange={(e) => set('name')(e.target.value)} />
      {config.hasSlug && dialog.kind === 'add' && (
        <TextField
          label={config.keyLabel ?? 'Link key'}
          hint={
            config.keyHint ??
            "Lowercase letters, digits and hyphens, e.g. data-structures. Used in links; it can't be changed later."
          }
          value={values.slug}
          error={errors.slug ?? errors.code}
          onChange={(e) => set('slug')(e.target.value)}
        />
      )}
      {config.hasDescription !== false && (
        <TextAreaField
          label="Description (optional)"
          value={values.description}
          rows={2}
          error={errors.description}
          onChange={(e) => set('description')(e.target.value)}
        />
      )}
      <TextField
        label="Display order"
        hint="Lower numbers come first."
        inputMode="numeric"
        value={values.sortOrder}
        error={errors.sortOrder}
        onChange={(e) => set('sortOrder')(e.target.value)}
      />
      {noteField}
      {dialog.kind === 'edit' && <p className="small muted">{Noun}s are never deleted. Hide one instead.</p>}
    </FormDialog>
  )
}
