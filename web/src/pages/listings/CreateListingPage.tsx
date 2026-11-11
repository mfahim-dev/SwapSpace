import { useNavigate } from 'react-router'
import { createListing } from '../../api/listings'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingForm } from '../../components/listings/ListingForm'
import { EMPTY_LISTING_FORM, type ListingFormValues } from '../../components/listings/listingFormValues'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { ProfileSetupCard } from '../../components/ui/ProfileSetupCard'
import { missingForProfile } from '../../lib/profileComplete'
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

          {/* The API refuses posts until the profile has a name and a campus (409
              PROFILE_INCOMPLETE), so say so before the whole form is filled in. */}
          {missingForProfile(profile) ? (
            <ProfileSetupCard
              missing={missingForProfile(profile)!}
              why="Listings show who's offering them and on which campus, so other students know who they'll meet and where."
            />
          ) : (
            <ListingMetaGate>
              {(meta) => (
                <ListingForm
                  mode="create"
                  meta={meta}
                  initialValues={EMPTY_LISTING_FORM}
                  ownerName={profile.displayName ?? ''}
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
