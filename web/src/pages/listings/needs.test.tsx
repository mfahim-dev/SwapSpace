import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { getListings, loadListingMeta } from '../../api/listings'
import { getMatches } from '../../api/matches'
import type { MyProfile } from '../../api/me'
import { closeNeed, createNeed, getMyNeeds, getNeed, getNeeds, updateNeed, type Need } from '../../api/needs'
import { META, makeNeed, SARA_WITH_NAME } from '../../test/listingFixtures'
import { makeMatch, matchPage } from '../../test/matchFixtures'
import { renderWithAuth, SARA, SIGNED_IN } from '../../test/renderWithAuth'
import { PostChooserPage } from '../PostChooserPage'
import { BrowseNeedsPage } from './BrowsePage'
import { CreateNeedPage } from './CreateNeedPage'
import { EditNeedPage } from './EditNeedPage'
import { MyNeedsPage } from './MyNeedsPage'
import { NeedDetailPage } from './NeedDetailPage'

vi.mock('../../api/listings', async (importOriginal) => ({
  ...(await (await import('../../test/mockListingsApi')).listingsApiMock(importOriginal)),
  getListings: vi.fn(),
}))
vi.mock('../../api/matches', () => ({ getMatches: vi.fn(), dismissMatch: vi.fn(), undoDismissMatch: vi.fn() }))
vi.mock('../../api/reports', () => ({ createReport: vi.fn(), loadReportOptions: vi.fn(() => new Promise(() => {})) }))
vi.mock('../../api/needs', () => ({
  getNeeds: vi.fn(),
  createNeed: vi.fn(),
  getNeed: vi.fn(),
  updateNeed: vi.fn(),
  closeNeed: vi.fn(),
  getMyNeeds: vi.fn(),
}))

const page = (items: Need[], extra = {}) => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  totalPages: 1,
  ...extra,
})

beforeEach(() => {
  vi.mocked(loadListingMeta).mockReset().mockResolvedValue(META)
  for (const fn of [getNeeds, createNeed, getNeed, updateNeed, closeNeed, getMyNeeds, getListings])
    vi.mocked(fn).mockReset()
  vi.mocked(getMatches).mockReset().mockResolvedValue(matchPage([]))
})

function render(ui: React.ReactElement, path: string, route = path, profile: MyProfile = SARA_WITH_NAME) {
  return renderWithAuth(ui, { path, route, session: SIGNED_IN, account: { status: 'ready', profile } })
}

describe('Post chooser', () => {
  it('offers both kinds of post', () => {
    render(<PostChooserPage />, '/post')

    expect(screen.getByRole('link', { name: /Offer something/ })).toHaveAttribute('href', '/listings/new')
    expect(screen.getByRole('link', { name: /Ask for something/ })).toHaveAttribute('href', '/needs/new')
  })
})

describe('CreateNeedPage', () => {
  async function fill(user = userEvent.setup()) {
    await user.click(await screen.findByLabelText('What are you looking for?'))
    await user.paste('Need help with SQL joins')
    await user.click(screen.getByRole('combobox', { name: 'Category' }))
    await user.click(screen.getByRole('option', { name: /Databases/ }))
    await user.click(screen.getByLabelText('Details'))
    await user.paste('Quiz on Thursday; I keep mixing up LEFT and INNER joins.')
    await user.click(screen.getByRole('checkbox', { name: /Skill or help/ }))
    await user.click(screen.getByRole('checkbox', { name: /Free help/ }))
    return user
  }

  it('asks for a display name first', () => {
    render(<CreateNeedPage />, '/needs/new', '/needs/new', SARA)

    expect(screen.getByRole('heading', { name: 'Add a display name and your campus first' })).toBeInTheDocument()
  })

  it('shows exchange options only for the chosen kinds of offer (several allowed)', async () => {
    const user = userEvent.setup()
    render(<CreateNeedPage />, '/needs/new')

    await screen.findByRole('group', { name: 'What kind of offer would help?' })
    expect(screen.queryByRole('group', { name: 'How would you like to exchange?' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: /Digital notes/ }))
    const modes = () =>
      within(screen.getByRole('group', { name: 'How would you like to exchange?' }))
        .getAllByRole('checkbox')
        .map((c) => (c as HTMLInputElement).value)
    expect(modes()).toEqual(['swap', 'give_away'])

    await user.click(screen.getByRole('checkbox', { name: /Physical item/ }))
    expect(modes()).toEqual(['swap', 'lend', 'give_away']) // union of both types' modes
  })

  it('drops modes that no longer fit when a type is unticked', async () => {
    const user = userEvent.setup()
    render(<CreateNeedPage />, '/needs/new')

    await user.click(await screen.findByRole('checkbox', { name: /Physical item/ }))
    await user.click(screen.getByRole('checkbox', { name: /Lend/ }))
    await user.click(screen.getByRole('checkbox', { name: /Digital notes/ }))
    await user.click(screen.getByRole('checkbox', { name: /Physical item/ })) // untick

    expect(screen.queryByRole('checkbox', { name: /Lend/ })).not.toBeInTheDocument()
  })

  it('points out missing fields without calling the API', async () => {
    const user = userEvent.setup()
    render(<CreateNeedPage />, '/needs/new')

    await user.click(await screen.findByRole('button', { name: 'Post need' }))

    expect(screen.getByText('Add a title')).toBeInTheDocument()
    expect(screen.getByText('Choose at least one kind of offer that would help')).toBeInTheDocument()
    expect(screen.getByLabelText('What are you looking for?')).toHaveFocus()
    expect(createNeed).not.toHaveBeenCalled()
  })

  it('posts and opens the new need', async () => {
    vi.mocked(createNeed).mockResolvedValue(makeNeed({ id: 'new-need' }))
    render(<CreateNeedPage />, '/needs/new')
    const user = await fill()

    await user.click(screen.getByRole('button', { name: 'Post need' }))

    expect(createNeed).toHaveBeenCalledWith({
      categoryId: META.categories[1]!.id,
      title: 'Need help with SQL joins',
      description: 'Quiz on Thursday; I keep mixing up LEFT and INNER joins.',
      desiredTypes: ['skill'],
      acceptableModes: ['free_help'],
      availability: [],
    })
    expect(await screen.findByTestId('location')).toHaveTextContent('/needs/new-need')
  })

  it("shows the API's message next to the right field", async () => {
    vi.mocked(createNeed).mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', {
        issues: [{ field: 'acceptableModes', message: 'For skill or help, choose from: Skill exchange, Free help' }],
      }),
    )
    render(<CreateNeedPage />, '/needs/new')
    const user = await fill()

    await user.click(screen.getByRole('button', { name: 'Post need' }))

    expect(await screen.findByText('For skill or help, choose from: Skill exchange, Free help')).toBeInTheDocument()
  })
})

describe('NeedDetailPage', () => {
  it('shows the need with what would help, and owner actions', async () => {
    vi.mocked(getNeed).mockResolvedValue(makeNeed())
    render(<NeedDetailPage />, '/needs/:id', '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d')

    expect(await screen.findByRole('heading', { level: 1, name: 'Need help with SQL joins' })).toBeInTheDocument()
    expect(screen.getByText('Free help')).toBeInTheDocument()
    expect(screen.getByText('Tuesday')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Edit need/ })).toHaveAttribute(
      'href',
      '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d/edit',
    )
  })

  it('closes after confirming and shows the closed state', async () => {
    const user = userEvent.setup()
    vi.mocked(getNeed).mockResolvedValue(makeNeed())
    vi.mocked(closeNeed).mockResolvedValue(
      makeNeed({
        status: 'closed',
        closedAt: '2026-11-09T09:00:00.000Z',
        viewerCan: { edit: false, close: false, report: false },
      }),
    )
    render(<NeedDetailPage />, '/needs/:id', '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d')

    await user.click(await screen.findByRole('button', { name: /Close need/ }))
    expect(screen.getByRole('dialog', { name: 'Close this need?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, close it' }))

    expect(closeNeed).toHaveBeenCalledWith('4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d')
    expect(await screen.findByText('Need closed')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Edit need/ })).not.toBeInTheDocument()
  })

  it('invites others to post a matching listing instead of showing owner actions', async () => {
    vi.mocked(getNeed).mockResolvedValue(
      makeNeed({ owner: { id: 'x', displayName: 'Bilal' }, viewerCan: { edit: false, close: false, report: true } }),
    )
    render(<NeedDetailPage />, '/needs/:id', '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d')

    expect(await screen.findByRole('link', { name: 'Post a listing that fits' })).toHaveAttribute(
      'href',
      '/listings/new',
    )
    expect(screen.queryByRole('button', { name: /Close need/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Report need' })).toBeInTheDocument()
  })

  it('shows suggestions for my own open need, a page at a time', async () => {
    vi.mocked(getNeed).mockResolvedValue(makeNeed())
    vi.mocked(getMatches).mockResolvedValue(matchPage([makeMatch()], { page: 2, total: 8, totalPages: 2, limit: 6 }))
    render(<NeedDetailPage />, '/needs/:id', '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d?page=2')

    const section = (await screen.findByRole('heading', { name: 'Suggestions for this need' })).closest('section')!
    expect(await within(section).findByRole('link', { name: 'SQL help for beginners' })).toBeInTheDocument()
    expect(getMatches).toHaveBeenCalledWith({ needId: '4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d', page: 2, limit: 6 })
    expect(within(section).getByRole('link', { name: /Previous/ })).toHaveAttribute(
      'href',
      '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d',
    )
  })

  it('offers to browse the category when nothing fits yet', async () => {
    vi.mocked(getNeed).mockResolvedValue(makeNeed())
    render(<NeedDetailPage />, '/needs/:id', '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d')

    expect(await screen.findByText(/No suggestions yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'browse Databases' })).toHaveAttribute(
      'href',
      '/listings?category=databases',
    )
  })

  it("doesn't load suggestions for someone else's need or a closed one", async () => {
    vi.mocked(getNeed).mockResolvedValue(
      makeNeed({ owner: { id: 'x', displayName: 'Bilal' }, viewerCan: { edit: false, close: false, report: true } }),
    )
    render(<NeedDetailPage />, '/needs/:id', '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d')

    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('heading', { name: 'Suggestions for this need' })).not.toBeInTheDocument()
    expect(getMatches).not.toHaveBeenCalled()
  })

  it('shows "not found" for a 404', async () => {
    vi.mocked(getNeed).mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Need not found'))
    render(<NeedDetailPage />, '/needs/:id', '/needs/x')

    expect(await screen.findByRole('heading', { name: 'Need not found' })).toBeInTheDocument()
  })
})

describe('EditNeedPage', () => {
  it('sends only the changed fields', async () => {
    const user = userEvent.setup()
    const need = makeNeed()
    vi.mocked(getNeed).mockResolvedValue(need)
    vi.mocked(updateNeed).mockResolvedValue(need)
    render(<EditNeedPage />, '/needs/:id/edit', `/needs/${need.id}/edit`)

    await user.click(await screen.findByRole('checkbox', { name: /Skill exchange/ }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(updateNeed).toHaveBeenCalledWith(need.id, { acceptableModes: ['skill_exchange', 'free_help'] })
  })

  it("explains why a closed need can't be edited", async () => {
    vi.mocked(getNeed).mockResolvedValue(
      makeNeed({ status: 'closed', viewerCan: { edit: false, close: false, report: false } }),
    )
    render(<EditNeedPage />, '/needs/:id/edit', '/needs/x/edit')

    expect(await screen.findByText('Closed needs can no longer be changed.')).toBeInTheDocument()
  })
})

describe('MyNeedsPage', () => {
  it('lists open needs under My posts → Needs', async () => {
    vi.mocked(getMyNeeds).mockResolvedValue(page([makeNeed()]))
    render(<MyNeedsPage />, '/me/needs')

    expect(await screen.findByRole('link', { name: 'Need help with SQL joins' })).toBeInTheDocument()
    expect(getMyNeeds).toHaveBeenCalledWith({ status: 'open', page: 1 })
    expect(screen.getByRole('link', { name: 'Needs' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('aria-current', 'page')
  })

  it('has empty states for open and closed', async () => {
    vi.mocked(getMyNeeds).mockResolvedValue(page([]))
    render(<MyNeedsPage />, '/me/needs', '/me/needs?status=closed')

    expect(await screen.findByRole('heading', { name: 'No closed needs' })).toBeInTheDocument()
  })
})

describe('Browse → Needs tab', () => {
  it('loads needs with the filters from the URL, and the tabs keep those filters', async () => {
    vi.mocked(getNeeds).mockResolvedValue(
      page([
        makeNeed({ owner: { id: 'x', displayName: 'Bilal' }, viewerCan: { edit: false, close: false, report: true } }),
      ]),
    )
    render(<BrowseNeedsPage />, '/needs', '/needs?q=sql&type=skill&page=2')

    expect(await screen.findByRole('link', { name: 'Need help with SQL joins' })).toHaveAttribute(
      'href',
      '/needs/4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c7d',
    )
    expect(vi.mocked(getNeeds).mock.lastCall![0]).toMatchObject({ q: 'sql', type: ['skill'], page: 2 })
    expect(screen.getByRole('link', { name: 'Needs' })).toHaveAttribute('aria-current', 'page')
    // Switching to Listings keeps the search and filters, back on page 1:
    expect(screen.getByRole('link', { name: 'Listings' })).toHaveAttribute('href', '/listings?q=sql&type=skill')
    expect(screen.getByRole('group', { name: 'Looking for' })).toBeInTheDocument()
  })

  it('has its own empty state', async () => {
    vi.mocked(getNeeds).mockResolvedValue(page([]))
    render(<BrowseNeedsPage />, '/needs')

    expect(await screen.findByRole('heading', { name: 'No needs posted yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Post the first need/ })).toHaveAttribute('href', '/needs/new')
  })
})
