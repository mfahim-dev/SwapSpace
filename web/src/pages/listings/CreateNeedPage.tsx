import { Link, useNavigate } from 'react-router'
import { createNeed } from '../../api/needs'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { NeedForm } from '../../components/listings/NeedForm'
import { EMPTY_NEED_FORM, type NeedFormValues } from '../../components/listings/needFormValues'
import { Icon } from '../../components/ui/Icon'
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
          {/* The API refuses needs without a display name (409), so say so up front. */}
          {!profile.displayName ? (
            <section className="card card--elevated setup-card" aria-labelledby="need-name-heading">
              <div className="setup-card__text">
                <span className="feature__icon">
                  <Icon name="user" size={22} />
                </span>
                <div>
                  <h2 id="need-name-heading">Add a display name first</h2>
                  <p>Needs show who's asking, so others know who they'd be helping.</p>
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
                <NeedForm
                  mode="create"
                  meta={meta}
                  initialValues={EMPTY_NEED_FORM}
                  ownerName={profile.displayName}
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
