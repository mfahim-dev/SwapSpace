import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listUsers, transferSuperAdmin, updateUser, type AdminUser } from '../../api/admin'
import { ApiError } from '../../api/client'
import { loadReportOptions } from '../../api/reports'
import { makeUser, ME_ROW } from '../../test/adminFixtures'
import { ADMIN, MEMBER, MODERATION_OPTIONS, MODERATOR } from '../../test/moderationFixtures'
import { renderWithAuth, SIGNED_IN } from '../../test/renderWithAuth'
import { AdminUsersPage } from './AdminUsersPage'

vi.mock('../../api/admin', () => ({ listUsers: vi.fn(), updateUser: vi.fn(), transferSuperAdmin: vi.fn() }))
vi.mock('../../api/reports', () => ({ loadReportOptions: vi.fn() }))
const listMock = vi.mocked(listUsers)
const updateMock = vi.mocked(updateUser)
const transferMock = vi.mocked(transferSuperAdmin)
const NOTE = 'Agreed with the department for the pilot.'
const page = (items: AdminUser[]) => ({ items, page: 1, limit: 20, total: items.length, totalPages: 1 })

beforeEach(() => {
  listMock.mockReset().mockResolvedValue(page([ME_ROW, makeUser()]))
  updateMock.mockReset()
  transferMock.mockReset()
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(MODERATION_OPTIONS)
})

function renderUsers(profile: object = ADMIN, route = '/admin/users') {
  return renderWithAuth(<AdminUsersPage />, {
    path: '/admin/users',
    route,
    session: SIGNED_IN,
    account: { status: 'ready', profile: profile as typeof ADMIN },
  })
}

async function fillReasonAndNote(dialog: HTMLElement, user: ReturnType<typeof userEvent.setup>, reason: string) {
  await user.click(within(dialog).getByRole('radio', { name: reason }))
  await user.type(within(dialog).getByRole('textbox', { name: 'Internal note' }), NOTE)
}

describe('AdminUsersPage (ADM-01)', () => {
  it('is "Page not found" for members and "Admins only" for moderators, without asking the API', async () => {
    const { unmount } = renderUsers(MEMBER)
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    unmount()
    renderUsers(MODERATOR)
    expect(await screen.findByRole('heading', { name: 'Admins only' })).toBeInTheDocument()
    expect(listMock).not.toHaveBeenCalled()
  })

  it('lists accounts with the super admin badge and only the allowed buttons', async () => {
    renderUsers()

    const me = (await screen.findByRole('heading', { name: /Muhammad Fahim/ })).closest('article')!
    expect(within(me).getByText('Super admin')).toBeInTheDocument()
    expect(within(me).getByText('This is you. To step back, use “Make super admin” on another admin.')).toBeInTheDocument()
    expect(within(me).queryByRole('button')).not.toBeInTheDocument()

    const kamal = screen.getByRole('heading', { name: 'Kamal Khan' }).closest('article')!
    expect(within(kamal).getByText('SP24-BCS-060@cuiatd.edu.pk')).toBeInTheDocument() // registration number shown uppercase
    expect(within(kamal).getByRole('button', { name: 'Change role' })).toBeInTheDocument()
    expect(within(kamal).getByRole('button', { name: 'Suspend' })).toBeInTheDocument()
    expect(within(kamal).queryByRole('button', { name: 'Reinstate' })).not.toBeInTheDocument()
  })

  it('changes a role with a reason and a note, then says so and updates the card', async () => {
    const user = userEvent.setup()
    updateMock.mockResolvedValue(makeUser({ role: 'moderator' }))
    renderUsers()

    await user.click(await screen.findByRole('button', { name: 'Change role' }))
    const dialog = screen.getByRole('dialog', { name: "Change Kamal Khan's role?" })
    expect(within(dialog).queryByRole('radio', { name: 'Member' })).not.toBeInTheDocument() // the current role

    await user.click(within(dialog).getByRole('button', { name: 'Change role' }))
    expect(within(dialog).getByText('Choose the new role')).toBeInTheDocument()
    expect(updateMock).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('radio', { name: 'Moderator' }))
    await fillReasonAndNote(dialog, user, 'Appointed for the pilot')
    await user.click(within(dialog).getByRole('button', { name: 'Change role' }))

    expect(updateMock).toHaveBeenCalledWith('kamal-1', { role: 'moderator', reason: 'appointed', note: NOTE })
    expect(await screen.findByText('Kamal Khan is now a moderator.')).toBeInTheDocument()
    expect(screen.getByText('Moderator', { selector: '.badge' })).toBeInTheDocument()
  })

  it('offers "Admin" only when the API allows making admins', async () => {
    const user = userEvent.setup()
    listMock.mockResolvedValue(
      page([
        makeUser({
          viewerCan: { changeRole: true, makeAdmin: false, suspend: true, reinstate: false, makeSuperAdmin: false },
        }),
      ]),
    )
    renderUsers({ ...ADMIN, isSuperAdmin: false, viewerCan: { moderate: true, administer: true, manageAdmins: false } })

    await user.click(await screen.findByRole('button', { name: 'Change role' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('radio', { name: 'Moderator' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('radio', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it("suspends with the rule broken, and shows the API's refusal in the dialog", async () => {
    const user = userEvent.setup()
    updateMock.mockRejectedValueOnce(
      new ApiError(403, 'SUPER_ADMIN_ONLY', 'Only the super admin can make, change or suspend admins'),
    )
    renderUsers()

    await user.click(await screen.findByRole('button', { name: 'Suspend' }))
    const dialog = screen.getByRole('dialog', { name: 'Suspend Kamal Khan?' })
    expect(dialog).toHaveTextContent('Their pending requests are cancelled; accepted exchanges stay.')
    await fillReasonAndNote(dialog, user, 'Harassment or misuse of contact details')
    await user.click(within(dialog).getByRole('button', { name: 'Suspend account' }))

    expect(updateMock).toHaveBeenCalledWith('kamal-1', { accountStatus: 'suspended', reason: 'harassment', note: NOTE })
    expect(
      await within(dialog).findByText('Only the super admin can make, change or suspend admins'),
    ).toBeInTheDocument()
    expect(dialog).toHaveAttribute('open')
  })

  it('hands over the super admin role, then reloads my account and the list', async () => {
    const user = userEvent.setup()
    listMock.mockResolvedValue(
      page([
        ME_ROW,
        makeUser({
          role: 'admin',
          viewerCan: { changeRole: true, makeAdmin: false, suspend: true, reinstate: false, makeSuperAdmin: true },
        }),
      ]),
    )
    transferMock.mockResolvedValue(makeUser({ role: 'admin', isSuperAdmin: true }))
    const { auth } = renderUsers()

    await user.click(await screen.findByRole('button', { name: 'Make super admin' }))
    const dialog = screen.getByRole('dialog', { name: 'Make Kamal Khan the super admin?' })
    expect(dialog).toHaveTextContent('You stay an admin, but you can no longer manage other admins')
    await fillReasonAndNote(dialog, user, 'Leaving the university')
    await user.click(within(dialog).getByRole('button', { name: 'Hand over the role' }))

    expect(transferMock).toHaveBeenCalledWith({ userId: 'kamal-1', reason: 'leaving', note: NOTE })
    expect(await screen.findByText('Kamal Khan is now the super admin.')).toBeInTheDocument()
    expect(auth.reloadAccount).toHaveBeenCalled()
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it('searches and filters through the URL', async () => {
    const user = userEvent.setup()
    renderUsers(ADMIN, '/admin/users?role=moderator')
    await screen.findByRole('heading', { name: 'Kamal Khan' })
    expect(listMock).toHaveBeenLastCalledWith({ q: undefined, role: 'moderator', status: undefined, page: 1 })

    await user.type(screen.getByRole('searchbox', { name: 'Search accounts' }), 'sp24-bcs-060')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/users?q=sp24-bcs-060&role=moderator')
  })
})
