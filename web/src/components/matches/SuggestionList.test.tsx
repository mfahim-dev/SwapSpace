import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { dismissMatch, getMatches, undoDismissMatch } from '../../api/matches'
import { OPTIONS, makeListing } from '../../test/listingFixtures'
import { makeMatch, matchPage, NEED_ID } from '../../test/matchFixtures'
import { renderWithAuth, SARA, SIGNED_IN } from '../../test/renderWithAuth'
import { SuggestionList } from './SuggestionList'

vi.mock('../../api/matches', () => ({ getMatches: vi.fn(), dismissMatch: vi.fn(), undoDismissMatch: vi.fn() }))

beforeEach(() => {
  vi.mocked(getMatches)
    .mockReset()
    .mockResolvedValue(matchPage([makeMatch()]))
  vi.mocked(dismissMatch).mockReset().mockResolvedValue(undefined)
  vi.mocked(undoDismissMatch).mockReset().mockResolvedValue(undefined)
})

function renderList(props: Partial<Parameters<typeof SuggestionList>[0]> = {}) {
  return renderWithAuth(
    <SuggestionList options={OPTIONS} limit={3} from="/" empty={<p>Nothing to suggest right now.</p>} {...props} />,
    { session: SIGNED_IN, account: { status: 'ready', profile: SARA } },
  )
}

describe('SuggestionCard (via SuggestionList)', () => {
  it('shows the listing, the reason and up to three ✓ chips, but never the score', async () => {
    renderList()

    const card = (await screen.findByRole('heading', { name: 'SQL help for beginners' })).closest('article')!
    expect(within(card).getByText('Relevant suggestion')).toBeInTheDocument()
    expect(within(card).getByText('Matches your need for “SQL joins help”')).toBeInTheDocument()
    // Compact card (2026-11-16): no "why" chips on the card; every reason is in the dialog.
    expect(within(card).queryByRole('list', { name: 'Why it fits' })).not.toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Why this suggestion?' })).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: /^Not useful/ })).toBeInTheDocument()
    expect(card).not.toHaveTextContent('99') // DESIGN.md: no scores
    expect(within(card).getByText(/Ali K\./)).toBeInTheDocument()
  })

  it('"Why this suggestion?" explains every reason in words and says nothing is sent', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(await screen.findByText('Why this suggestion?'))

    expect(screen.getByText('Both are in Databases')).toBeVisible()
    expect(screen.getByText("You're both at Dhamtour")).toBeVisible()
    expect(screen.getByText('Suggestions are only ideas. Nothing is ever sent for you.')).toBeVisible()
  })

  it('labels a verified mutual match differently and shows the proof', async () => {
    const user = userEvent.setup()
    vi.mocked(getMatches).mockResolvedValue(
      matchPage([
        makeMatch({
          kind: 'mutual',
          mutual: {
            theirNeed: { id: 'n2', title: 'Calculator for the exam' },
            yourListing: { id: 'l2', title: 'Casio fx-991' },
            detail: "Your “Casio fx-991” fits Ali K.'s need “Calculator for the exam”",
          },
        }),
      ]),
    )
    renderList()

    expect(await screen.findByText('Mutual match')).toBeInTheDocument()
    expect(screen.queryByText('Relevant suggestion')).not.toBeInTheDocument()
    await user.click(screen.getByText('Why this suggestion?'))
    expect(
      screen.getByText(
        "Your “Casio fx-991” fits Ali K.'s need “Calculator for the exam”, so you could help each other.",
      ),
    ).toBeVisible()
  })

  it('links the title to the listing (with a way back) and Request exchange to the request form', async () => {
    renderList()

    const listingId = makeListing().id
    expect(await screen.findByRole('link', { name: 'SQL help for beginners' })).toHaveAttribute(
      'href',
      `/listings/${listingId}`,
    )
    expect(screen.getByRole('link', { name: 'Request exchange' })).toHaveAttribute(
      'href',
      `/listings/${listingId}/request`,
    )
    expect(screen.queryByRole('link', { name: 'View' })).not.toBeInTheDocument() // the title is the link
  })

  it('links to the need only in mixed lists like Home (the reason already names it)', async () => {
    renderList({ showNeed: true })
    // Visible "Open"; screen readers hear which need it opens.
    expect(await screen.findByRole('link', { name: 'Open your need “SQL joins help”' })).toHaveAttribute(
      'href',
      `/needs/${NEED_ID}`,
    )
    // "Matches your need" + the need's title on its own line (cut with "…", full title on hover).
    expect(screen.getByText('Matches your need')).toBeInTheDocument()
    expect(screen.getByTitle('SQL joins help')).toHaveClass('suggestion-card__need-title')
  })

  it('has no need link where the need is already the context (its own page or group)', async () => {
    renderList()
    await screen.findByText('SQL help for beginners')
    expect(screen.queryByRole('link', { name: /^Open your need/ })).not.toBeInTheDocument()
    expect(screen.getByText('Matches your need for “SQL joins help”')).toBeInTheDocument() // the API's sentence
  })
})

describe('SuggestionList: loading, empty, error', () => {
  it('asks the API for the right need, page and limit', async () => {
    renderList({ needId: NEED_ID, page: 2, limit: 6 })
    await screen.findByText('SQL help for beginners')
    expect(getMatches).toHaveBeenCalledWith({ needId: NEED_ID, page: 2, limit: 6 })
  })

  it('shows the empty message when there is nothing to suggest', async () => {
    vi.mocked(getMatches).mockResolvedValue(matchPage([]))
    renderList()
    expect(await screen.findByText('Nothing to suggest right now.')).toBeInTheDocument()
  })

  it('shows an error with Try again', async () => {
    const user = userEvent.setup()
    vi.mocked(getMatches).mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderList()

    expect(await screen.findByText("We couldn't load suggestions")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('SQL help for beginners')).toBeInTheDocument()
  })
})

describe('Not useful + Undo', () => {
  it('hides the card, says so, moves focus to Undo; Undo brings it back', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(await screen.findByRole('button', { name: /^Not useful/ }))

    expect(dismissMatch).toHaveBeenCalledWith(NEED_ID, makeListing().id)
    expect(screen.queryByText('SQL help for beginners')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Hidden from suggestions for “SQL joins help”.')
    const undo = screen.getByRole('button', { name: 'Undo' })
    await waitFor(() => expect(undo).toHaveFocus())

    await user.click(undo)

    expect(undoDismissMatch).toHaveBeenCalledWith(NEED_ID, makeListing().id)
    expect(await screen.findByRole('link', { name: 'SQL help for beginners' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    expect(getMatches).toHaveBeenCalledTimes(1) // no reload: the card comes back in place
  })

  it('the Not useful button says what it hides (its name starts with the visible words)', async () => {
    renderList()
    expect(
      await screen.findByRole('button', {
        name: 'Not useful: hide “SQL help for beginners” from suggestions for “SQL joins help”',
      }),
    ).toBeInTheDocument()
  })

  it('keeps the card and explains when hiding fails', async () => {
    const user = userEvent.setup()
    vi.mocked(dismissMatch).mockRejectedValue(
      new ApiError(409, 'NEED_CLOSED', "This need is closed and can't be changed"),
    )
    renderList()

    await user.click(await screen.findByRole('button', { name: /^Not useful/ }))

    expect(screen.getByText('SQL help for beginners')).toBeInTheDocument()
    expect(await screen.findByRole('status')).toHaveTextContent("Couldn't hide it.")
  })

  it('shows the empty message once the last card is hidden', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(await screen.findByRole('button', { name: /^Not useful/ }))

    expect(screen.getByText('Nothing to suggest right now.')).toBeInTheDocument()
  })
})
