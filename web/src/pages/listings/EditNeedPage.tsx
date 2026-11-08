import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import type { ListingMeta } from '../../api/listings'
import { getNeed, updateNeed, type Need, type UpdateNeedInput } from '../../api/needs'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { NeedForm } from '../../components/listings/NeedForm'
import type { NeedFormValues } from '../../components/listings/needFormValues'
import { LoadingScreen } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

export function EditNeedPage() {
  useDocumentTitle('Edit need')
  return (
    <RequireSignedIn>
      {(profile) => <ListingMetaGate>{(meta) => <EditNeed meta={meta} ownerName={profile.displayName} />}</ListingMetaGate>}
    </RequireSignedIn>
  )
}

function toFormValues(need: Need): NeedFormValues {
  return {
    categoryId: need.category.id,
    title: need.title,
    description: need.description,
    desiredTypes: need.desiredTypes,
    acceptableModes: need.acceptableModes,
    availability: need.availability,
  }
}

// PATCH sends only what changed.
function changesBetween(before: NeedFormValues, after: NeedFormValues): UpdateNeedInput {
  const changes: UpdateNeedInput = {}
  for (const key of Object.keys(before) as (keyof NeedFormValues)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) Object.assign(changes, { [key]: after[key] })
  }
  return changes
}

function EditNeed({ meta, ownerName }: { meta: ListingMeta; ownerName: string | null }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { state, reload } = useLoader(`need:${id}`, () => getNeed(id))

  if (state.status === 'loading') return <LoadingScreen message="Loading need…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            icon="search"
            title="Need not found"
            action={
              <Link to="/me/needs" className="button button--secondary">
                Go to my needs
              </Link>
            }
          >
            It may have been closed, or the link is wrong.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this need" error={state.error} onRetry={reload} />
        )}
      </div>
    )
  }

  const need = state.data
  const initialValues = toFormValues(need)

  if (!need.viewerCan.edit) {
    return (
      <div className="container page">
        <EmptyState
          icon="lock"
          title="You can't edit this need"
          action={
            <Link to={`/needs/${need.id}`} className="button button--secondary">
              <Icon name="arrowLeft" size={18} />
              Back to the need
            </Link>
          }
        >
          {need.status === 'closed' ? 'Closed needs can no longer be changed.' : 'Only the student who posted it can edit it.'}
        </EmptyState>
      </div>
    )
  }

  async function save(values: NeedFormValues) {
    await updateNeed(need.id, changesBetween(initialValues, values))
    navigate(`/needs/${need.id}`, { state: { flash: 'updated' } })
  }

  return (
    <div className="container page">
      <div className="page-header">
        <Link to={`/needs/${need.id}`} className="back-link">
          <Icon name="arrowLeft" size={16} />
          Back to the need
        </Link>
        <h1>Edit need</h1>
      </div>
      <NeedForm
        mode="edit"
        meta={meta}
        initialValues={initialValues}
        ownerName={ownerName}
        submitLabel="Save changes"
        cancelTo={`/needs/${need.id}`}
        onSubmit={save}
      />
    </div>
  )
}
