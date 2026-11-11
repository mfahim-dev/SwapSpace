import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCategory, listCategories, listSpots, updateCategory, updateSpot } from '../../api/admin'
import { ApiError } from '../../api/client'
import { loadReportOptions } from '../../api/reports'
import { makeCategory, makeSpot } from '../../test/adminFixtures'
import { ADMIN, MODERATION_OPTIONS } from '../../test/moderationFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { AdminCategoriesPage } from './AdminCategoriesPage'
import { AdminSpotsPage } from './AdminSpotsPage'

vi.mock('../../api/admin', () => ({
  listCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  listSpots: vi.fn(),
  createSpot: vi.fn(),
  updateSpot: vi.fn(),
}))
vi.mock('../../api/reports', () => ({ loadReportOptions: vi.fn() }))

beforeEach(() => {
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(MODERATION_OPTIONS)
  vi.mocked(listCategories)
    .mockReset()
    .mockResolvedValue({
      items: [
        makeCategory(),
        makeCategory({
          id: 'cat-2',
          slug: 'old-subject',
          name: 'Old subject',
          isActive: false,
          sortOrder: 9,
          listingCount: 1,
          needCount: 0,
        }),
      ],
    })
  vi.mocked(createCategory).mockReset()
  vi.mocked(updateCategory).mockReset()
  vi.mocked(listSpots)
    .mockReset()
    .mockResolvedValue({ items: [makeSpot()] })
  vi.mocked(updateSpot).mockReset()
})

const render = (ui: React.ReactElement, path: string) =>
  renderWithAuth(ui, { path, route: path, session: SIGNED_IN, account: { status: 'ready', profile: ADMIN } })

describe('AdminCategoriesPage (ADM-02)', () => {
  it('lists every category, hidden ones marked, with how many posts use each', async () => {
    render(<AdminCategoriesPage />, '/admin/categories')

    const databases = (await screen.findByRole('heading', { name: 'Databases' })).closest('article')!
    expect(databases).toHaveTextContent('Link key: databases')
    expect(databases).toHaveTextContent('4 listings · 1 need · Order 3')
    const old = screen.getByRole('heading', { name: 'Old subject' }).closest('article')!
    expect(within(old).getByText('Hidden')).toBeInTheDocument()
    expect(within(old).getByRole('button', { name: 'Show Old subject' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Categories' })).toHaveAttribute('aria-current', 'page')
  })

  it("adds a category with a link key; the API's field message shows under the field", async () => {
    const user = userEvent.setup()
    vi.mocked(createCategory)
      .mockRejectedValueOnce(
        new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', {
          issues: [
            { field: 'slug', message: 'Use lowercase letters, digits and single hyphens, e.g. data-structures' },
          ],
        }),
      )
      .mockResolvedValueOnce(
        makeCategory({
          id: 'cat-3',
          slug: 'data-structures',
          name: 'Data structures',
          sortOrder: 4,
          listingCount: 0,
          needCount: 0,
        }),
      )
    render(<AdminCategoriesPage />, '/admin/categories')

    await user.click(await screen.findByRole('button', { name: 'Add category' }))
    const dialog = screen.getByRole('dialog', { name: 'Add a category' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Data structures')
    await user.type(within(dialog).getByRole('textbox', { name: 'Link key' }), 'Data Structures')
    const order = within(dialog).getByRole('textbox', { name: 'Display order' })
    await user.clear(order)
    await user.type(order, '4')
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))

    expect(await within(dialog).findByText(/Use lowercase letters/)).toBeInTheDocument()
    const slug = within(dialog).getByRole('textbox', { name: 'Link key' })
    await user.clear(slug)
    await user.type(slug, 'data-structures')
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))

    expect(createCategory).toHaveBeenLastCalledWith({
      name: 'Data structures',
      slug: 'data-structures',
      sortOrder: 4,
      description: undefined,
      note: undefined,
    })
    expect(await screen.findByText('Added Data structures.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Data structures' })).toBeInTheDocument()
  })

  it('hides a category after saying what that means, with an optional note', async () => {
    const user = userEvent.setup()
    vi.mocked(updateCategory).mockResolvedValue(makeCategory({ isActive: false }))
    render(<AdminCategoriesPage />, '/admin/categories')

    await user.click(await screen.findByRole('button', { name: 'Hide Databases' }))
    const dialog = screen.getByRole('dialog', { name: 'Hide “Databases”?' })
    expect(dialog).toHaveTextContent("Students can't choose it for new posts")
    await user.type(within(dialog).getByRole('textbox', { name: 'Note (optional)' }), 'Merged into Programming.')
    await user.click(within(dialog).getByRole('button', { name: 'Hide category' }))

    expect(updateCategory).toHaveBeenCalledWith('cat-1', { isActive: false, note: 'Merged into Programming.' })
    expect(await screen.findByText('Databases is hidden.')).toBeInTheDocument()
  })

  it('edits name and order without a link key field; a name clash is explained', async () => {
    const user = userEvent.setup()
    vi.mocked(updateCategory).mockRejectedValue(
      new ApiError(409, 'CATEGORY_EXISTS', 'A category with this name or slug already exists'),
    )
    render(<AdminCategoriesPage />, '/admin/categories')

    await user.click(await screen.findByRole('button', { name: 'Edit Databases' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit “Databases”' })
    expect(within(dialog).queryByRole('textbox', { name: 'Link key' })).not.toBeInTheDocument()
    const name = within(dialog).getByRole('textbox', { name: 'Name' })
    await user.clear(name)
    await user.type(name, 'Old subject')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await within(dialog).findByText('A category with this name or slug already exists')).toBeInTheDocument()
  })
})

describe('AdminSpotsPage (ADM-03)', () => {
  it('shows how many meetings used a spot, and hides it on request', async () => {
    const user = userEvent.setup()
    vi.mocked(updateSpot).mockResolvedValue(makeSpot({ isActive: false }))
    render(<AdminSpotsPage />, '/admin/spots')

    const spot = (await screen.findByRole('heading', { name: 'Library entrance (Dhamtour)' })).closest('article')!
    expect(spot).toHaveTextContent('Used for 7 meetings')
    expect(spot).not.toHaveTextContent('Link key')

    await user.click(within(spot).getByRole('button', { name: 'Hide Library entrance (Dhamtour)' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('It disappears from the meeting picker')
    await user.click(within(dialog).getByRole('button', { name: 'Hide campus spot' }))
    expect(updateSpot).toHaveBeenCalledWith('spot-1', { isActive: false, note: undefined })
  })
})
