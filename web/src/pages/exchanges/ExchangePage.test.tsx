import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acceptExchange,
  changeExchangeStatus,
  declineExchange,
  getExchange,
  loadExchangeOptions,
} from '../../api/exchanges'
import { loadListingMeta } from '../../api/listings'
import { META } from '../../test/listingFixtures'
import { ALI, can, EXCHANGE_OPTIONS, makeExchange, SARA_PERSON } from '../../test/exchangeFixtures'
import { renderWithAuth, SARA, SIGNED_IN } from '../../test/renderWithAuth'
import { stubPhoneScreen } from '../../test/phoneScreen'
import { ExchangePage } from './ExchangePage'

// Only the network functions are mocked; the display helpers stay real.
vi.mock('../../api/exchanges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/exchanges')>()),
  getExchange: vi.fn(),
  acceptExchange: vi.fn(),
  declineExchange: vi.fn(),
  changeExchangeStatus: vi.fn(),
  loadExchangeOptions: vi.fn(),
}))
vi.mock('../../api/listings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/listings')>()),
  loadListingMeta: vi.fn(),
}))

vi.mock('../../api/reports', () => ({ createReport: vi.fn(), loadReportOptions: vi.fn(() => new Promise(() => {})) }))

const SARA_READY = { status: 'ready' as const, profile: { ...SARA, displayName: 'Sara Khan' } }

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  vi.mocked(loadExchangeOptions).mockReset().mockResolvedValue(EXCHANGE_OPTIONS)
  vi.mocked(getExchange).mockReset()
  vi.mocked(acceptExchange).mockReset()
  vi.mocked(declineExchange).mockReset()
  vi.mocked(changeExchangeStatus).mockReset()
})

function renderExchange(exchange = makeExchange()) {
  vi.mocked(getExchange).mockResolvedValue(exchange)
  return renderWithAuth(<ExchangePage />, {
    path: '/exchanges/:id',
    route: '/exchanges/exch-0000-0000-0000-000000000001',
    session: SIGNED_IN,
    account: SARA_READY,
  })
}

describe('ExchangePage', () => {
  it('on phones, folds the contact form behind one button until you choose to share', async () => {
    stubPhoneScreen()
    try {
      const user = userEvent.setup()
      renderExchange(makeExchange({ status: 'accepted', viewerCan: can({ shareContact: true }) }))

      const open = await screen.findByRole('button', { name: 'Share my contact details' })
      expect(screen.queryByRole('button', { name: /^Share with/ })).not.toBeInTheDocument()
      await user.click(open)
      expect(screen.getByRole('button', { name: /^Share with/ })).toBeInTheDocument()
      expect(screen.getAllByRole('textbox')[0]).toHaveFocus()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('lets a participant report the other person (the exchange goes with it)', async () => {
    renderExchange()
    expect(await screen.findByRole('button', { name: 'Report Ali Raza' })).toBeInTheDocument()
  })

  it('shows only the actions the API allows (viewerCan)', async () => {
    // Owner looking at a pending request: accept or decline, nothing else.
    renderExchange(
      makeExchange({
        viewerRole: 'owner',
        owner: SARA_PERSON,
        requester: ALI,
        nextStep: { who: 'you', code: 'answer', label: 'Accept or decline this request' },
        viewerCan: can({ accept: true, reject: true }),
      }),
    )

    expect(await screen.findByRole('button', { name: /Accept request/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Decline' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /handed over/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Confirm it's done/ })).not.toBeInTheDocument()
  })

  it('shows "Your move" and the API\'s next-step label', async () => {
    renderExchange(
      makeExchange({
        viewerRole: 'owner',
        owner: SARA_PERSON,
        requester: ALI,
        nextStep: { who: 'you', code: 'answer', label: 'Accept or decline this request' },
        viewerCan: can({ accept: true, reject: true }),
      }),
    )

    expect(await screen.findByText('Your move')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Accept or decline this request' })).toBeInTheDocument()
  })

  it('accepts a request and shows the updated state', async () => {
    const user = userEvent.setup()
    renderExchange(
      makeExchange({
        viewerRole: 'owner',
        owner: SARA_PERSON,
        requester: ALI,
        nextStep: { who: 'you', code: 'answer', label: 'Accept or decline this request' },
        viewerCan: can({ accept: true, reject: true }),
      }),
    )
    vi.mocked(acceptExchange).mockResolvedValue(
      makeExchange({
        status: 'accepted',
        viewerRole: 'owner',
        owner: SARA_PERSON,
        requester: ALI,
        acceptedAt: '2026-11-08T10:00:00.000Z',
        nextStep: { who: 'you', code: 'plan_meeting', label: 'Agree where and when to meet' },
        viewerCan: can({ cancel: true, proposeMeeting: true }),
        events: [],
      }),
    )

    await user.click(await screen.findByRole('button', { name: /Accept request/ }))

    expect(vi.mocked(acceptExchange)).toHaveBeenCalledWith('exch-0000-0000-0000-000000000001')
    expect(await screen.findByRole('heading', { name: 'Agree where and when to meet' })).toBeInTheDocument()
  })

  it("after an action: a status line in the API's words, and the newly reached step is marked", async () => {
    const user = userEvent.setup()
    renderExchange(
      makeExchange({
        viewerRole: 'owner',
        owner: SARA_PERSON,
        requester: ALI,
        nextStep: { who: 'you', code: 'answer', label: 'Accept or decline this request' },
        viewerCan: can({ accept: true, reject: true }),
      }),
    )
    vi.mocked(acceptExchange).mockResolvedValue(
      makeExchange({
        status: 'accepted',
        viewerRole: 'owner',
        owner: SARA_PERSON,
        requester: ALI,
        nextStep: { who: 'you', code: 'plan_meeting', label: 'Agree where and when to meet' },
        viewerCan: can({ cancel: true, proposeMeeting: true }),
        events: [
          {
            id: 'ev-1',
            type: 'requested',
            fromStatus: null,
            toStatus: 'pending',
            reason: null,
            actor: ALI,
            createdAt: '2026-11-08T09:00:00.000Z',
          },
          {
            id: 'ev-2',
            type: 'accepted',
            fromStatus: 'pending',
            toStatus: 'accepted',
            reason: null,
            actor: SARA_PERSON,
            createdAt: '2026-11-08T10:00:00.000Z',
          },
        ],
      }),
    )
    const progress = await screen.findByRole('list', { name: 'Progress' })
    expect(progress.querySelector('.stepper__step--reached')).toBeNull() // no cue on first load

    await user.click(screen.getByRole('button', { name: /Accept request/ }))

    // Event text from /exchange-options (viewer-aware) + the API's nextStep label.
    expect(await screen.findByText('You accepted. Agree where and when to meet')).toBeInTheDocument()
    expect(
      screen.getByText('You accepted. Agree where and when to meet').closest('[role="status"]'),
    ).toBeInTheDocument()
    const reached = progress.querySelectorAll('.stepper__step--reached')
    expect([...reached].map((step) => step.textContent)).toEqual(['Accepted (current step)'])
    expect(progress.querySelector('[aria-current="step"]')).toHaveTextContent('Accepted')
  })

  it('has one primary button per screen: the cards below the "Your move" card use secondary ones', async () => {
    renderExchange(
      makeExchange({
        status: 'accepted',
        acceptedAt: '2026-11-08T10:00:00.000Z',
        nextStep: { who: 'you', code: 'plan_meeting', label: 'Agree where and when to meet' },
        viewerCan: can({ cancel: true, proposeMeeting: true, start: true, shareContact: true }),
      }),
    )
    const plan = await screen.findByRole('link', { name: /Plan the meeting/ })
    expect(plan).toHaveClass('button')
    expect(plan).not.toHaveClass('button--secondary')
    expect(screen.getByRole('button', { name: /Suggest a time and place/ })).toHaveClass('button--secondary')
    // The quiet link says exactly what it does, and the meeting card keeps only the time window.
    expect(screen.getByRole('button', { name: 'Already handed over? Mark as handed over' })).toBeInTheDocument()
    expect(screen.getByText(/In person: between 08:00 and 20:45, campus time/)).toBeInTheDocument()
  })

  it('cancelling asks first and says what will happen', async () => {
    const user = userEvent.setup()
    renderExchange(
      makeExchange({
        status: 'accepted',
        acceptedAt: '2026-11-08T10:00:00.000Z',
        nextStep: { who: 'you', code: 'plan_meeting', label: 'Agree where and when to meet' },
        viewerCan: can({ cancel: true, proposeMeeting: true }),
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Cancel this exchange' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel this exchange?' })
    expect(dialog).toHaveTextContent(/contact details are removed for both of you/)
    expect(dialog).toHaveTextContent(/can't be undone/)
    expect(vi.mocked(changeExchangeStatus)).not.toHaveBeenCalled()
  })

  it('labels the note "You wrote" above the quote', async () => {
    renderExchange()
    const label = await screen.findByText('You wrote')
    expect(label.nextElementSibling?.tagName).toBe('BLOCKQUOTE')
  })

  it('requires a reason to cancel, and sends the chosen one', async () => {
    const user = userEvent.setup()
    renderExchange(
      makeExchange({
        status: 'accepted',
        viewerRole: 'requester',
        acceptedAt: '2026-11-08T10:00:00.000Z',
        nextStep: { who: 'you', code: 'plan_meeting', label: 'Agree where and when to meet' },
        viewerCan: can({ cancel: true, proposeMeeting: true, start: true }),
      }),
    )
    vi.mocked(changeExchangeStatus).mockResolvedValue(
      makeExchange({
        status: 'cancelled',
        endedAt: '2026-11-08T11:00:00.000Z',
        nextStep: { who: 'nobody', code: 'ended', label: 'This exchange has ended.' },
        viewerCan: can({}),
        events: [],
      }),
    )

    await user.click(await screen.findByRole('button', { name: 'Cancel this exchange' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel this exchange?' })
    // Confirm without choosing a reason: nothing is sent.
    await user.click(within(dialog).getByRole('button', { name: 'Cancel exchange' }))
    expect(vi.mocked(changeExchangeStatus)).not.toHaveBeenCalled()
    expect(within(dialog).getByText('Choose a reason')).toBeInTheDocument()

    await user.click(within(dialog).getByLabelText("We couldn't agree a time"))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel exchange' }))
    expect(vi.mocked(changeExchangeStatus)).toHaveBeenCalledWith(
      'exch-0000-0000-0000-000000000001',
      'cancelled',
      'cant_agree_time',
    )
  })

  it('declines with an optional reason', async () => {
    const user = userEvent.setup()
    renderExchange(
      makeExchange({
        viewerRole: 'owner',
        owner: SARA_PERSON,
        requester: ALI,
        nextStep: { who: 'you', code: 'answer', label: 'Accept or decline this request' },
        viewerCan: can({ accept: true, reject: true }),
      }),
    )
    vi.mocked(declineExchange).mockResolvedValue(makeExchange({ status: 'rejected', viewerCan: can({}), events: [] }))

    await user.click(await screen.findByRole('button', { name: 'Decline' }))
    const dialog = screen.getByRole('dialog', { name: 'Decline this request?' })
    await user.click(within(dialog).getByLabelText("The timing doesn't work for me"))
    await user.click(within(dialog).getByRole('button', { name: 'Decline request' }))

    expect(vi.mocked(declineExchange)).toHaveBeenCalledWith('exch-0000-0000-0000-000000000001', 'timing')
  })

  it('shows history with the API wording', async () => {
    renderExchange(
      makeExchange({
        viewerRole: 'requester',
        events: [
          {
            id: 'e1',
            type: 'requested',
            fromStatus: null,
            toStatus: 'pending',
            reason: null,
            actor: SARA_PERSON,
            createdAt: '2026-11-08T09:00:00.000Z',
          },
          {
            id: 'e2',
            type: 'accepted',
            fromStatus: 'pending',
            toStatus: 'accepted',
            reason: null,
            actor: ALI,
            createdAt: '2026-11-08T10:00:00.000Z',
          },
        ],
      }),
    )

    expect(await screen.findByText('You sent a request')).toBeInTheDocument()
    expect(screen.getByText('Ali Raza accepted')).toBeInTheDocument()
  })
})
