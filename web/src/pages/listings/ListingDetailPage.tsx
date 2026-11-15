import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { listExchanges } from '../../api/exchanges'
import { archiveListing, getListing, labelFor, type Listing, type ListingMeta } from '../../api/listings'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { AvailabilityView } from '../../components/listings/AvailabilityGrid'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { HiddenPostNotice } from '../../components/moderation/HiddenPostNotice'
import { ReportAction } from '../../components/reports/ReportAction'
import { statusBadge, typeIcon } from '../../components/listings/listingDisplay'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Alert, LoadingScreen } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { errorMessage } from '../../lib/errorMessage'
import { formatDate } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'
import { backLinkFrom, type BackLink } from '../../lib/backLink'
import { Avatar } from '../../components/ui/Avatar'

type Flash = 'created' | 'updated' | 'archived'

const FLASH_MESSAGES: Record<Flash, { title: string; text: string }> = {
  created: { title: 'Your listing is live', text: 'Other students can now find it.' },
  updated: { title: 'Changes saved', text: 'Other students see the new version right away.' },
  archived: {
    title: 'Listing archived',
    text: "Other students can't see it any more. It stays here for your records.",
  },
}

export function ListingDetailPage() {
  return (
    <RequireSignedIn>
      {() => <ListingMetaGate>{(meta) => <ListingDetail meta={meta} />}</ListingMetaGate>}
    </RequireSignedIn>
  )
}

function ListingDetail({ meta }: { meta: ListingMeta }) {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { state, reload, setData } = useLoader(`listing:${id}`, () => getListing(id))

  // Passed by the page we came from: a one-time message ("Your listing is live"), and/or
  // the page to go back to (browse results with their filters, suggestions, Home).
  const passed = location.state as { flash?: Flash; from?: string } | null
  const [flash, setFlash] = useState<Flash | null>(passed?.flash ?? null)
  const [backTo] = useState<BackLink | null>(backLinkFrom(passed?.from))
  useEffect(() => {
    // Forget it in the browser history, so a refresh doesn't show it again.
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  useDocumentTitle(state.status === 'ready' ? state.data.title : 'Listing')

  if (state.status === 'loading') return <LoadingScreen message="Loading listing…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            icon="tag"
            title="Listing not found"
            action={
              <Link to="/listings" className="button button--secondary">
                Browse listings
              </Link>
            }
          >
            It may have been archived by its owner, or the link is wrong.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this listing" error={state.error} onRetry={reload} />
        )}
      </div>
    )
  }

  return (
    <ListingView
      listing={state.data}
      meta={meta}
      flash={flash}
      backTo={backTo}
      onArchived={(updated) => {
        setData(updated)
        setFlash('archived')
      }}
      onRefresh={async () => setData(await getListing(id))}
    />
  )
}

interface ListingViewProps {
  listing: Listing
  meta: ListingMeta
  flash: Flash | null
  backTo: BackLink | null
  onArchived: (listing: Listing) => void
  onRefresh: () => Promise<void> // fetch it again in place (no loading screen)
}

function ListingView({ listing, meta, flash, backTo, onArchived, onRefresh }: ListingViewProps) {
  const { options } = meta
  const [confirming, setConfirming] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [archiveError, setArchiveError] = useState<string | null>(null)
  const archived = listing.status === 'archived'
  const isMine = listing.viewerCan.edit || listing.viewerCan.archive || archived
  const badge = statusBadge(listing.status)

  async function confirmArchive() {
    setArchiving(true)
    setArchiveError(null)
    try {
      const updated = await archiveListing(listing.id)
      setConfirming(false)
      onArchived(updated)
    } catch (err) {
      setConfirming(false)
      setArchiveError(errorMessage(err))
    } finally {
      setArchiving(false)
    }
  }

  return (
    <div className="container page">
      <Link to={backTo?.to ?? (isMine ? '/me/listings' : '/listings')} className="back-link">
        <Icon name="arrowLeft" size={16} />
        {backTo?.label ?? (isMine ? 'My listings' : 'Browse listings')}
      </Link>

      {flash && (
        <Alert tone="success" title={FLASH_MESSAGES[flash].title}>
          <p>{FLASH_MESSAGES[flash].text}</p>
        </Alert>
      )}
      {archiveError && (
        <Alert tone="error" title="Couldn't archive this listing">
          <p>{archiveError}</p>
        </Alert>
      )}

      {/* Order in the HTML = order on a phone (DESIGN.md §4): title, then who offers it with the
          Request action, then the details. On wide screens the grid puts the owner card in the
          right-hand column. Changing the HTML order (not just CSS) keeps reading and Tab order
          the same as what you see. */}
      <div className="detail-layout detail-layout--action-first">
        <header className="detail-header detail-layout__head">
          <div className="listing-card__meta">
            <span className={`type-pill type-pill--${listing.type}`}>
              <Icon name={typeIcon(listing.type)} size={15} />
              {labelFor(options.types, listing.type)}
            </span>
            <span className="listing-card__category">{listing.category.name}</span>
            {/* Visitors only ever see active listings, so a status badge only helps when archived. */}
            {archived && (
              <span className={`badge badge--${badge.tone}`}>
                <span className="badge__dot" />
                {badge.label}
              </span>
            )}
          </div>
          <h1 className="detail-header__title">{listing.title}</h1>
          <p className="small muted">
            Posted {formatDate(listing.createdAt)}
            {listing.updatedAt.slice(0, 10) !== listing.createdAt.slice(0, 10) &&
              ` · Updated ${formatDate(listing.updatedAt)}`}
            {listing.archivedAt && ` · Archived ${formatDate(listing.archivedAt)}`}
          </p>
        </header>
        <aside className="detail-aside">
          <section className="card owner-card" aria-labelledby="owner-heading">
            <h2 id="owner-heading" className="editor-aside__label">
              Offered by
            </h2>
            <div className="owner-card__person">
              <Avatar name={listing.owner.displayName} fallback={'S'} photoUrl={listing.owner.photoUrl} size="lg" />
              <div>
                <p className="owner-card__name">
                  {/* The name opens their profile (study details they chose to share). */}
                  <Link to={`/people/${listing.owner.id}`} className="owner-card__link">
                    {listing.owner.displayName ?? 'SwapSpace member'}
                  </Link>
                </p>
                {listing.owner.activeListings !== undefined && !isMine && (
                  <p className="small muted">
                    {listing.owner.activeListings} active {listing.owner.activeListings === 1 ? 'listing' : 'listings'}
                  </p>
                )}
              </div>
            </div>

            {(listing.viewerCan.edit || listing.viewerCan.archive) && (
              <div className="owner-card__actions">
                {listing.viewerCan.edit && (
                  <Link to={`/listings/${listing.id}/edit`} className="button button--block">
                    <Icon name="edit" size={18} />
                    Edit listing
                  </Link>
                )}
                {listing.viewerCan.archive && (
                  <button
                    type="button"
                    className="button button--secondary button--block"
                    onClick={() => setConfirming(true)}
                  >
                    <Icon name="archive" size={18} />
                    Archive
                  </button>
                )}
              </div>
            )}

            {!isMine && <RequestAction listingId={listing.id} />}
            {listing.viewerCan.report && (
              <ReportAction
                target={{ type: 'listing', id: listing.id }}
                label="Report listing"
                title="Report this listing"
              />
            )}
            {isMine && (
              <Link to="/exchanges?role=received" className="text-link">
                Requests you've received <Icon name="arrowRight" size={16} />
              </Link>
            )}
          </section>

          <section className="safety-card" aria-labelledby="safety-heading">
            <h2 id="safety-heading" className="safety-card__title">
              <Icon name="shield" size={18} /> Meeting safely
            </h2>
            <ul>
              <li>Meet in a busy, public place on campus.</li>
              <li>Check the item before you hand anything over.</li>
              <li>SwapSpace never involves money. Don't send any.</li>
            </ul>
          </section>
        </aside>
        <article className="detail-main">
          {listing.moderation ? (
            // The owner (and staff) see why: the reason's label from the API, never the internal note.
            <HiddenPostNotice
              kind="listing"
              notice={listing.moderation}
              isOwner={!listing.viewerCan.report}
              canAppeal={listing.viewerCan.appeal === true}
              onAppealed={onRefresh}
            >
              <p>
                Other students can't see it any more, and pending requests for it were cancelled. It stays here for your
                records.
              </p>
            </HiddenPostNotice>
          ) : (
            archived && (
              <Alert tone="info" title="This listing is archived">
                <p>Only you can see it. Archived listings can't be edited.</p>
              </Alert>
            )
          )}

          <section className="card" aria-labelledby="about-heading">
            <h2 id="about-heading" className="detail-section-title">
              Description
            </h2>
            <p className="detail-description">{listing.description}</p>
          </section>

          <section className="card" aria-labelledby="terms-heading">
            <h2 id="terms-heading" className="detail-section-title">
              Exchange terms
            </h2>
            <dl className="detail-list">
              <div>
                <dt>Ways to exchange</dt>
                <dd>
                  <ul className="mode-list">
                    {listing.exchangeModes.map((mode) => {
                      const option = options.exchangeModes.find((m) => m.value === mode)
                      return (
                        <li key={mode}>
                          <strong>{option?.label ?? mode}</strong>
                          {option && <span className="muted"> · {option.description}</span>}
                        </li>
                      )
                    })}
                  </ul>
                </dd>
              </div>
              {listing.condition && (
                <div>
                  <dt>Condition</dt>
                  <dd>
                    <strong>{labelFor(options.conditions, listing.condition)}</strong>
                    <span className="muted">
                      {' '}
                      · {options.conditions.find((c) => c.value === listing.condition)?.description}
                    </span>
                  </dd>
                </div>
              )}
              <div>
                <dt>Usually free</dt>
                <dd>
                  <AvailabilityView options={options} value={listing.availability} />
                </dd>
              </div>
              {listing.rightsDeclared && (
                <div>
                  <dt>Sharing rights</dt>
                  <dd>
                    <span className="detail-list__note">
                      <Icon name="shield" size={14} /> The owner declared these are their own materials or that they may
                      share them.
                    </span>
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </article>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Archive this listing?"
        confirmLabel="Archive listing"
        busyLabel="Archiving…"
        tone="danger"
        busy={archiving}
        onConfirm={() => void confirmArchive()}
        onCancel={() => setConfirming(false)}
      >
        <p>
          <strong>“{listing.title}”</strong> will be hidden from other students and can't be edited afterwards. You can
          always post a new listing.
        </p>
      </ConfirmDialog>
    </div>
  )
}

// "Request exchange" (DESIGN.md §10 wording), or a link to the request I already have open for this listing
// (the API allows one open request per student per listing).
function RequestAction({ listingId }: { listingId: string }) {
  const { state } = useLoader(`open-request:${listingId}`, () =>
    listExchanges({ role: 'sent', status: ['pending', 'accepted', 'in_progress'], limit: 50 }),
  )
  const existing = state.status === 'ready' ? state.data.items.find((x) => x.listing.id === listingId) : undefined
  if (existing) {
    return (
      <div className="owner-card__actions">
        <p className="small muted">You already have an open request for this.</p>
        <Link to={`/exchanges/${existing.id}`} className="button button--secondary button--block">
          View your request
        </Link>
      </div>
    )
  }
  return (
    <div className="owner-card__actions">
      <Link to={`/listings/${listingId}/request`} className="button button--lg button--block">
        <Icon name="swap" size={18} />
        Request exchange
      </Link>
      <p className="small muted">Nothing about you is shared until they accept.</p>
    </div>
  )
}
