import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { updateMe, type MyProfile } from '../../api/me'
import { SARA } from '../../test/renderWithAuth'
import { EmailSettingsCard } from './EmailSettingsCard'

vi.mock('../../api/me', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/me')>()),
  updateMe: vi.fn(),
}))
const updateMeMock = vi.mocked(updateMe)

beforeEach(() => {
  updateMeMock.mockReset()
})

const emailSwitch = () => screen.getByRole('switch', { name: 'Email me when an exchange needs me' })

describe('EmailSettingsCard', () => {
  it('shows the saved choice and turns emails off at once (no Save button)', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    const updated: MyProfile = { ...SARA, emailNotifications: false }
    updateMeMock.mockResolvedValue(updated)
    render(<EmailSettingsCard enabled onSaved={onSaved} />)

    expect(emailSwitch()).toHaveAttribute('aria-checked', 'true')
    await user.click(emailSwitch())

    expect(updateMeMock).toHaveBeenCalledWith({ emailNotifications: false })
    expect(emailSwitch()).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('status')).toHaveTextContent('Saved. No more exchange emails.')
    expect(onSaved).toHaveBeenCalledWith(updated)
  })

  it('keeps the switch where it was and says why when saving fails', async () => {
    const user = userEvent.setup()
    updateMeMock.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    render(<EmailSettingsCard enabled={false} onSaved={vi.fn()} />)

    await user.click(emailSwitch())

    expect(emailSwitch()).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('alert')).toHaveTextContent("Can't reach the SwapSpace server.")
  })

  it('is the #notifications target the emails link to', () => {
    const { container } = render(<EmailSettingsCard enabled onSaved={vi.fn()} />)
    expect(container.querySelector('#notifications')).not.toBeNull()
  })
})
