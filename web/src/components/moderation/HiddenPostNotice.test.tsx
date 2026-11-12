import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppeal, type HiddenNotice } from '../../api/appeals'
import { ApiError } from '../../api/client'
import { loadReportOptions } from '../../api/reports'
import { MODERATION_OPTIONS } from '../../test/moderationFixtures'
import { HiddenPostNotice } from './HiddenPostNotice'

vi.mock('../../api/appeals', () => ({ createAppeal: vi.fn() }))
vi.mock('../../api/reports', () => ({ loadReportOptions: vi.fn() }))
const createMock = vi.mocked(createAppeal)
const MESSAGE = 'These are my own handwritten notes, not a scan.'

const NOTICE: HiddenNotice = {
  actionId: 'hide-1',
  hiddenReasonLabel: 'Pirated or copyrighted material',
  hiddenAt: '2026-11-10T10:00:00.000Z',
  appealableUntil: '2026-11-24T10:00:00.000Z',
  appeal: null,
}

beforeEach(() => {
  createMock.mockReset()
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(MODERATION_OPTIONS)
})

function renderNotice(props: Partial<Parameters<typeof HiddenPostNotice>[0]> = {}) {
  const onAppealed = vi.fn(() => Promise.resolve())
  render(
    <HiddenPostNotice kind="listing" notice={NOTICE} isOwner canAppeal onAppealed={onAppealed} {...props}>
      <p>Other students can't see it any more.</p>
    </HiddenPostNotice>,
  )
  return { onAppealed }
}

describe('HiddenPostNotice', () => {
  it('shows the rule and lets the owner ask for a review until the deadline', () => {
    renderNotice()
    expect(screen.getByText('Hidden by a moderator: Pirated or copyrighted material')).toBeInTheDocument()
    expect(screen.getByText(/You can ask for a review until/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask for a review' })).toBeInTheDocument()
  })

  it('sends the message, refreshes the post and says what happens next', async () => {
    const user = userEvent.setup()
    createMock.mockResolvedValue({ id: 'appeal-1' })
    const { onAppealed } = renderNotice()

    await user.click(screen.getByRole('button', { name: 'Ask for a review' }))
    const dialog = screen.getByRole('dialog', { name: 'Ask for a review' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Your message' }), MESSAGE)
    await user.click(within(dialog).getByRole('button', { name: 'Send for review' }))

    expect(createMock).toHaveBeenCalledWith({ actionId: 'hide-1', message: MESSAGE })
    expect(onAppealed).toHaveBeenCalled()
    const status = await screen.findByText(/Sent\. A different moderator will review it/)
    expect(status.closest('[role="status"]')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Ask for a review' })).not.toBeInTheDocument()
  })

  it("shows the API's message under the field and keeps the dialog open", async () => {
    const user = userEvent.setup()
    createMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Invalid', {
        issues: [{ field: 'message', message: 'Tell us a bit more (at least 10 characters)' }],
      }),
    )
    renderNotice()
    await user.click(screen.getByRole('button', { name: 'Ask for a review' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'Your message' }), 'short')
    await user.click(within(dialog).getByRole('button', { name: 'Send for review' }))
    expect(await within(dialog).findByText('Tell us a bit more (at least 10 characters)')).toBeInTheDocument()
  })

  it("409 (already asked, or too late): closes, refreshes, and shows the API's words", async () => {
    const user = userEvent.setup()
    createMock.mockRejectedValue(
      new ApiError(409, 'ALREADY_APPEALED', 'You already asked for a review of this decision'),
    )
    const { onAppealed } = renderNotice()
    await user.click(screen.getByRole('button', { name: 'Ask for a review' }))
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Your message' }), MESSAGE)
    await user.click(screen.getByRole('button', { name: 'Send for review' }))
    expect(await screen.findByText('You already asked for a review of this decision')).toBeInTheDocument()
    expect(onAppealed).toHaveBeenCalled()
  })

  it('waiting, and the answer (status + reason label from the API)', () => {
    const appeal = {
      status: 'pending' as const,
      statusLabel: 'Waiting for a review',
      message: MESSAGE,
      createdAt: '2026-11-11T10:00:00.000Z',
      decidedAt: null,
      decidedReasonLabel: null,
    }
    const { unmount } = render(
      <HiddenPostNotice kind="listing" notice={{ ...NOTICE, appeal }} isOwner canAppeal={false} onAppealed={vi.fn()}>
        <p />
      </HiddenPostNotice>,
    )
    expect(screen.getByText(/You asked for a review on .* A different moderator will look at it/)).toBeInTheDocument()
    unmount()

    render(
      <HiddenPostNotice
        kind="listing"
        notice={{
          ...NOTICE,
          appeal: {
            ...appeal,
            status: 'upheld',
            statusLabel: 'Hide upheld',
            decidedAt: '2026-11-12T10:00:00.000Z',
            decidedReasonLabel: 'The rule was broken',
          },
        }}
        isOwner
        canAppeal={false}
        onAppealed={vi.fn()}
      >
        <p />
      </HiddenPostNotice>,
    )
    expect(screen.getByText('Hide upheld')).toBeInTheDocument()
    expect(screen.getByText(/: The rule was broken\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for a review' })).not.toBeInTheDocument()
  })

  it('after the deadline: says so, no button', () => {
    renderNotice({ canAppeal: false })
    expect(screen.getByText(/The time to ask for a review ended on/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for a review' })).not.toBeInTheDocument()
  })

  it('staff (not the owner) never get the button', () => {
    renderNotice({ isOwner: false, canAppeal: false })
    expect(screen.queryByRole('button', { name: 'Ask for a review' })).not.toBeInTheDocument()
    expect(screen.queryByText(/The time to ask/)).not.toBeInTheDocument()
  })
})
