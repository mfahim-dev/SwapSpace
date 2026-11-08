import { Link, useNavigate } from 'react-router'
import { createListing } from '../../api/listings'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingForm } from '../../components/listings/ListingForm'
import { EMPTY_LISTING_FORM, type ListingFormValues } from '../../components/listings/listingFormValues'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { Icon } from '../../components/ui/Icon'
import { useDocumentTitle } from '../../lib/useDocumentTitle'

export function CreateListingPage() {
  useDocumentTitle('Post a listing')
  const navigate = useNavigate()

  async function publish(values: ListingFormValues) {
    const listing = await createListing({
      type: values.type,
      categoryId: values.categoryId,
      title: values.title,
      description: values.description,
      exchangeModes: values.exchangeModes,
      condition: values.condition || null,
      availability: values.availability,
      // Only sent when the type asks for it (the API rejects it otherwise).
      ...(values.rightsDeclaration ? { rightsDeclaration: true } : {}),
    })
    navigate(`/listings/${listing.id}`, { state: { flash: 'created' } })
  }

  return (
    <RequireSignedIn>
      {(profile) => (
        <div className="container page">
          <div className="page-header">
            <h1>Post a listing</h1>
            <p className="muted">Offer a book, your notes or a skill to other students on campus.</p>
          </div>

          {/* The API refuses listings without a display name (409 PROFILE_INCOMPLETE).
              Saying so up front saves the user from filling in the whole form first. */}
          {!profile.displayName ? (
            <section className="card card--elevated setup-card" aria-labelledby="name-needed-heading">
              <div className="setup-card__text">
                <span className="feature__icon">
                  <Icon name="user" size={22} />
                </span>
                <div>
                  <h2 id="name-needed-heading">Add a display name first</h2>
                  <p>Listings show who's offering them, so other students know who they'll meet.</p>
                </div>
              </div>
              <Link to="/profile" className="button">
                Set up profile
                <Icon name="arrowRight" size={18} />
              </Link>
            </section>
          ) : (
            <ListingMetaGate>
              {(meta) => (
                <ListingForm
                  mode="create"
                  meta={meta}
                  initialValues={EMPTY_LISTING_FORM}
                  ownerName={profile.displayName}
                  submitLabel="Publish listing"
                  cancelTo="/me/listings"
                  onSubmit={publish}
                />
              )}
            </ListingMetaGate>
          )}
        </div>
      )}
    </RequireSignedIn>
  )
}
