import { useNavigate } from 'react-router'
import { createNeed } from '../../api/needs'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { NeedForm } from '../../components/listings/NeedForm'
import { EMPTY_NEED_FORM, type NeedFormValues } from '../../components/listings/needFormValues'
import { ProfileSetupCard } from '../../components/ui/ProfileSetupCard'
import { missingForProfile } from '../../lib/profileComplete'
import { useDocumentTitle } from '../../lib/useDocumentTitle'

export function CreateNeedPage() {
  useDocumentTitle('Post a need')
  const navigate = useNavigate()

  async function post(values: NeedFormValues) {
    const need = await createNeed({ ...values })
    navigate(`/needs/${need.id}`, { state: { flash: 'created' } })
  }

  return (
    <RequireSignedIn>
      {(profile) => (
        <div className="container page">
          <div className="page-header">
            <h1>Post a need</h1>
            <p className="muted">Ask for a book, someone's notes or help with a subject. Other students can find it.</p>
          </div>
          {/* The API refuses needs until the profile has a name and a campus (409), so say so up front. */}
          {missingForProfile(profile) ? (
            <ProfileSetupCard
              missing={missingForProfile(profile)!}
              why="Needs show who's asking and on which campus, so others know who they'd be helping and where to meet."
            />
          ) : (
            <ListingMetaGate>
              {(meta) => (
                <NeedForm
                  mode="create"
                  meta={meta}
                  initialValues={EMPTY_NEED_FORM}
                  ownerName={profile.displayName ?? ''}
                  submitLabel="Post need"
                  cancelTo="/me/needs"
                  onSubmit={post}
                />
              )}
            </ListingMetaGate>
          )}
        </div>
      )}
    </RequireSignedIn>
  )
}
