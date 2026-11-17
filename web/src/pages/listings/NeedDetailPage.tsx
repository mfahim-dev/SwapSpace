import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import { labelFor, type ListingMeta } from '../../api/listings'
import { closeNeed, getNeed, type Need } from '../../api/needs'
import { RequireSignedIn } from '../../auth/RequireSignedIn'
import { AvailabilityView } from '../../components/listings/AvailabilityGrid'
import { ListingMetaGate } from '../../components/listings/ListingMetaGate'
import { SuggestionList } from '../../components/matches/SuggestionList'
import { Pagination } from '../../components/ui/Pagination'
import { statusBadge, typeIcon } from '../../components/listings/listingDisplay'
import { HiddenPostNotice } from '../../components/moderation/HiddenPostNotice'
import { ReportAction } from '../../components/reports/ReportAction'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Alert, LoadingScreen } from '../../components/ui/Feedback'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState } from '../../components/ui/StateMessage'
import { errorMessage } from '../../lib/errorMessage'
import { formatDate } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useLoader } from '../../lib/useLoader'
import { Avatar } from '../../components/ui/Avatar'

type Flash = 'created' | 'updated' | 'closed'

const FLASH_MESSAGES: Record<Flash, { title: string; text: string }> = {
  created: { title: 'Your need is posted', text: 'Other students can now find it under Browse → Needs.' },
  updated: { title: 'Changes saved', text: 'Other students see the new version right away.' },
  closed: { title: 'Need closed', text: "Others can't see it any more. It stays here for your records." },
}

export function NeedDetailPage() {
  return (
    <RequireSignedIn>{() => <ListingMetaGate>{(meta) => <NeedDetail meta={meta} />}</ListingMetaGate>}</RequireSignedIn>
  )
}

function NeedDetail({ meta }: { meta: ListingMeta }) {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { state, reload, setData } = useLoader(`need:${id}`, () => getNeed(id))

  const passed = location.state as { flash?: Flash; from?: string } | null
  const [flash, setFlash] = useState<Flash | null>(passed?.flash ?? null)
  const [backTo] = useState<string | null>(passed?.from?.startsWith('/needs') ? passed.from : null)
  useEffect(() => {
    if (location.state) navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location, navigate])

  useDocumentTitle(state.status === 'ready' ? state.data.title : 'Need')

  if (state.status === 'loading') return <LoadingScreen message="Loading need…" />
  if (state.status === 'error') {
    return (
      <div className="container page">
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            icon="search"
            title="Need not found"
            action={
              <Link to="/needs" className="button button--secondary">
                Browse needs
              </Link>
            }
          >
            It may have been closed by the student who posted it, or the link is wrong.
          </EmptyState>
        ) : (
          <ErrorState title="We couldn't load this need" error={state.error} onRetry={reload} />
        )}
      </div>
    )
  }

  return (
    <NeedView
      need={state.data}
      meta={meta}
      flash={flash}
      backTo={backTo}
      onClosed={(updated) => {
        setData(updated)
        setFlash('closed')
      }}
      onRefresh={async () => setData(await getNeed(id))}
    />
  )
}

interface NeedViewProps {
  need: Need
  meta: ListingMeta
  flash: Flash | null
  backTo: string | null
  onClosed: (need: Need) => void
  onRefresh: () => Promise<void> // fetch it again in place (no loading screen)
}

function NeedView({ need, meta, flash, backTo, onClosed, onRefresh }: NeedViewProps) {
  const { options } = meta
  const [confirming, setConfirming] = useState(false)
  const [closing, setClosing] = useState(false)
  const [closeError, setCloseError] = useState<string | null>(null)
  const closed = need.status === 'closed'
  const isMine = need.viewerCan.edit || need.viewerCan.close || closed
  const badge = statusBadge(need.status)

  async function confirmClose() {
    setClosing(true)
    setCloseError(null)
    try {
      const updated = await closeNeed(need.id)
      setConfirming(false)
      onClosed(updated)
    } catch (err) {
      setConfirming(false)
      setCloseError(errorMessage(err))
    } finally {
      setClosing(false)
    }
  }

  return (
    <div className="container page">
      <Link to={backTo ?? (isMine ? '/me/needs' : '/needs')} className="back-link">
        <Icon name="arrowLeft" size={16} />
        {backTo ? 'Back to results' : isMine ? 'My needs' : 'Browse needs'}
      </Link>

      {flash && (
        <Alert tone="success" title={FLASH_MESSAGES[flash].title}>
          <p>{FLASH_MESSAGES[flash].text}</p>
        </Alert>
      )}
      {closeError && (
        <Alert tone="error" title="Couldn't close this need">
          <p>{closeError}</p>
        </Alert>
      )}

      <div className="detail-layout">
        <article className="detail-main">
          <header className="detail-header">
            <div className="listing-card__meta">
              <span className="type-pill type-pill--need">
                <Icon name="search" size={15} />
                Need
              </span>
              <span className="listing-card__category">{need.category.name}</span>
              <span className={`badge badge--${badge.tone}`}>
                <span className="badge__dot" />
                {badge.label}
              </span>
            </div>
            <h1 className="detail-header__title">{need.title}</h1>
            <p className="small muted">
              Posted {formatDate(need.createdAt)}
              {need.updatedAt.slice(0, 10) !== need.createdAt.slice(0, 10) &&
                ` · Updated ${formatDate(need.updatedAt)}`}
              {need.closedAt && ` · Closed ${formatDate(need.closedAt)}`}
            </p>
          </header>

          {need.moderation ? (
            <HiddenPostNotice
              kind="need"
              notice={need.moderation}
              isOwner={!need.viewerCan.report}
              canAppeal={need.viewerCan.appeal === true}
              onAppealed={onRefresh}
            >
              <p>Other students can't see it any more. It stays here for your records.</p>
            </HiddenPostNotice>
          ) : (
            closed && (
              <Alert tone="info" title="This need is closed">
                <p>Only you can see it. Closed needs can't be edited.</p>
              </Alert>
            )
          )}

          <section className="card" aria-labelledby="need-details-heading">
            <h2 id="need-details-heading" className="detail-section-title">
              Details
            </h2>
            <p className="detail-description">{need.description}</p>
          </section>

          <section className="card" aria-labelledby="need-terms-heading">
            <h2 id="need-terms-heading" className="detail-section-title">
              What would help
            </h2>
            <dl className="detail-list">
              <div>
                <dt>Looking for</dt>
                <dd>
                  <ul className="tag-list">
                    {need.desiredTypes.map((type) => (
                      <li key={type} className="tag tag--with-icon">
                        <Icon name={typeIcon(type)} size={13} />
                        {labelFor(options.types, type)}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div>
                <dt>Ways to exchange</dt>
                <dd>
                  <ul className="mode-list">
                    {need.acceptableModes.map((mode) => {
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
              <div>
                <dt>Usually free</dt>
                <dd>
                  <AvailabilityView options={options} value={need.availability} />
                </dd>
              </div>
            </dl>
          </section>

          {/* Only the owner sees suggestions for a need (the API answers 403 for anyone else),
              and only while it's open. */}
          {need.viewerCan.edit && <NeedSuggestions need={need} meta={meta} />}
        </article>

        <aside className="detail-aside">
          <section className="card owner-card" aria-labelledby="need-owner-heading">
            <h2 id="need-owner-heading" className="editor-aside__label">
              Asked by
            </h2>
            <div className="owner-card__person">
              <Avatar name={need.owner.displayName} fallback={'S'} photoUrl={need.owner.photoUrl} size="lg" />
              <p className="owner-card__name">
                <Link to={`/people/${need.owner.id}`} className="owner-card__link">
                  {need.owner.displayName ?? 'SwapSpace member'}
                </Link>
              </p>
            </div>

            {(need.viewerCan.edit || need.viewerCan.close) && (
              <div className="owner-card__actions">
                {need.viewerCan.edit && (
                  <Link to={`/needs/${need.id}/edit`} className="button button--block">
                    <Icon name="edit" size={18} />
                    Edit need
                  </Link>
                )}
                {need.viewerCan.close && (
                  <button
                    type="button"
                    className="button button--secondary button--block"
                    onClick={() => setConfirming(true)}
                  >
                    <Icon name="check" size={18} />
                    Close need
                  </button>
                )}
              </div>
            )}

            {!isMine && (
              <>
                <p className="hint-box small">
                  <Icon name="swap" size={18} />
                  Offering to help directly arrives with exchanges soon.
                </p>
                <Link to="/listings/new" className="button button--secondary button--block">
                  <Icon name="plus" size={18} />
                  Post a listing that fits
                </Link>
              </>
            )}
            {need.viewerCan.report && (
              <ReportAction target={{ type: 'need', id: need.id }} label="Report need" title="Report this need" />
            )}
          </section>

          {/* The same box, words and icon as on the listing page (consistency). */}
          <section className="safety-card" aria-labelledby="need-safety-heading">
            <h2 id="need-safety-heading" className="safety-card__title">
              <Icon name="shield" size={18} /> Meeting safely
            </h2>
            <ul>
              <li>Meet in a busy, public place on campus.</li>
              <li>Check the item before you hand anything over.</li>
              <li>SwapSpace never involves money. Don't send any.</li>
            </ul>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Close this need?"
        confirmLabel="Yes, close it"
        busyLabel="Closing…"
        busy={closing}
        onConfirm={() => void confirmClose()}
        onCancel={() => setConfirming(false)}
      >
        <p>
          Found it, or don't need it any more? <strong>“{need.title}”</strong> will be hidden from other students and
          can't be edited afterwards. You can always post a new need.
        </p>
      </ConfirmDialog>
    </div>
  )
}

const SUGGESTIONS_PER_PAGE = 6

// SUG-01 on my own need's page: every suggestion for it, a page at a time (?page= in the URL,
// so Back from a listing returns to the same page).
function NeedSuggestions({ need, meta }: { need: Need; meta: ListingMeta }) {
  const [params] = useSearchParams()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const here = (n: number) => (n > 1 ? `/needs/${need.id}?page=${n}` : `/needs/${need.id}`)

  return (
    <section className="home-section" aria-labelledby="need-suggestions-heading">
      <div className="section-head">
        <h2 id="need-suggestions-heading" className="section-head__title">
          Suggestions for this need
        </h2>
      </div>
      <p className="muted small">Offers on campus that fit, with the reasons why. Nothing is ever sent for you.</p>
      <SuggestionList
        options={meta.options}
        needId={need.id}
        page={page}
        limit={SUGGESTIONS_PER_PAGE}
        from={here(page)}
        empty={
          <p className="muted">
            No suggestions yet. We'll show offers here as students post things that fit. You can also{' '}
            <Link to={`/listings?category=${encodeURIComponent(need.category.slug)}`}>browse {need.category.name}</Link>
            .
          </p>
        }
        footer={(result) => <Pagination page={result.page} totalPages={result.totalPages} hrefFor={here} />}
      />
    </section>
  )
}
