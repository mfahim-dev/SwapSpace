import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { getListing, updateListing, type Listing, type UpdateListingInput } from '../../api/listings'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingForm } from '../../components/listings/ListingForm'
import type { ListingFormValues } from '../../components/listings/listingFormValues'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { LoadingScreen } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'

export function EditListingPage() {
  useDocumentTitle('Edit listing')
  return (
    <RequireSignedIn>
      {(profile) => <ListingMetaGate>{(meta) => <EditListing meta={meta} ownerName={profile.displayName} />}</ListingMetaGate>}
    </RequireSignedIn>
  )
}

function toFormValues(listing: Listing): ListingFormValues {
  return {
    type: listing.type,
    categoryId: listing.category.id,
    title: listing.title,
    description: listing.description,
    exchangeModes: listing.exchangeModes,
    condition: listing.condition ?? '',
    availability: listing.availability,
    rightsDeclaration: listing.rightsDeclared,
  }
}

// PATCH sends only what changed.
function changesBetween(before: ListingFormValues, after: ListingFormValues): UpdateListingInput {
  const changes: UpdateListingInput = {}
  if (after.categoryId !== before.categoryId) changes.categoryId = after.categoryId
  if (after.title !== before.title) changes.title = after.title
  if (after.description !== before.description) changes.description = after.description
  if (JSON.stringify(after.exchangeModes) !== JSON.stringify(before.exchangeModes)) changes.exchangeModes = after.exchangeModes
  if (after.condition !== before.condition) changes.condition = after.condition || null
  if (JSON.stringify(after.availability) !== JSON.stringify(before.availability)) changes.availability = after.availability
  return changes
}

function EditListing({ meta, ownerName }: { meta: Parameters<typeof ListingForm>[0]['meta']; ownerName: string | null }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { state, reload } = useLoader(`listing:${id}`, () => getListing(id))

  if (state.status === 'loading') return <LoadingScreen message="Loading listing…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            icon="tag"
            title="Listing not found"
            action={
              <Link to="/me/listings" className="button button--secondary">
                Go to my listings
              </Link>
            }
          >
            It may have been archived, or the link is wrong.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this listing" error={state.error} onRetry={reload} />
        )}
      </div>
    )
  }

  const listing = state.data
  const initialValues = toFormValues(listing)

  // The API decides who may edit (viewerCan). The API would refuse the save anyway.
  if (!listing.viewerCan.edit) {
    return (
      <div className="container page">
        <EmptyState
          icon="lock"
          title="You can't edit this listing"
          action={
            <Link to={`/listings/${listing.id}`} className="button button--secondary">
              <Icon name="arrowLeft" size={18} />
              Back to the listing
            </Link>
          }
        >
          {listing.status === 'archived'
            ? 'Archived listings can no longer be changed.'
            : 'Only the student who posted it can edit it.'}
        </EmptyState>
      </div>
    )
  }

  async function save(values: ListingFormValues) {
    const changes = changesBetween(initialValues, values)
    await updateListing(listing.id, changes)
    navigate(`/listings/${listing.id}`, { state: { flash: 'updated' } })
  }

  return (
    <div className="container page">
      <div className="page-header">
        <Link to={`/listings/${listing.id}`} className="back-link">
          <Icon name="arrowLeft" size={16} />
          Back to the listing
        </Link>
        <h1>Edit listing</h1>
      </div>
      <ListingForm
        mode="edit"
        meta={meta}
        initialValues={initialValues}
        ownerName={ownerName}
        submitLabel="Save changes"
        cancelTo={`/listings/${listing.id}`}
        onSubmit={save}
      />
    </div>
  )
}
