import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createReport, loadReportOptions, type ReportOptions } from '../../api/reports'
import { ReportAction } from './ReportAction'

vi.mock('../../api/reports', () => ({ createReport: vi.fn(), loadReportOptions: vi.fn() }))
const createMock = vi.mocked(createReport)

// What GET /report-options answers (fictional ids below; labels as in the API).
const general = [
  { code: 'spam_scam', label: 'Spam or scam', detailsRequired: false },
  { code: 'inappropriate', label: 'Inappropriate or offensive', detailsRequired: false },
]
export const REPORT_OPTIONS: ReportOptions = {
  targetTypes: ['listing', 'need', 'user'],
  reasons: {
    listing: [
      ...general,
      { code: 'pirated', label: 'Pirated or copyrighted material', detailsRequired: false },
      { code: 'money', label: 'Asking for money', detailsRequired: false },
      { code: 'other', label: 'Other', detailsRequired: true },
    ],
    need: [...general, { code: 'other', label: 'Other', detailsRequired: true }],
    user: [
      ...general,
      { code: 'harassment', label: 'Harassment or misuse of contact details', detailsRequired: false },
      { code: 'other', label: 'Other', detailsRequired: true },
    ],
  },
  statuses: [],
  limits: { detailsMin: 10, detailsMax: 500, perUserPer24h: 10 },
}

const LISTING_ID = '3f9a1c7e-5b2d-4e8f-9a6c-0d1e2f3a4b5c'

beforeEach(() => {
  createMock.mockReset()
  vi.mocked(loadReportOptions).mockReset().mockResolvedValue(REPORT_OPTIONS)
})

function renderListingReport() {
  render(
    <ReportAction target={{ type: 'listing', id: LISTING_ID }} label="Report listing" title="Report this listing" />,
  )
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Report listing' }))
  const dialog = screen.getByRole('dialog', { name: 'Report this listing' })
  await within(dialog).findByRole('radio', { name: 'Spam or scam' })
  return dialog
}

describe('ReportAction', () => {
  it('offers only the reasons the API lists for this kind of target, with the reassurance visible before sending', async () => {
    const user = userEvent.setup()
    renderListingReport()
    const dialog = await openDialog(user)

    expect(within(dialog).getByRole('radio', { name: 'Pirated or copyrighted material' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('radio', { name: /Harassment/ })).not.toBeInTheDocument()
    expect(dialog).toHaveTextContent("Moderators review every report. The person won't know who reported them.")
    expect(within(dialog).getByRole('textbox', { name: 'Details (optional)' })).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: 'Spam or scam' })).toHaveFocus() // first choice, ready to pick
  })

  it('asks for a reason before sending anything', async () => {
    const user = userEvent.setup()
    renderListingReport()
    const dialog = await openDialog(user)

    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    expect(within(dialog).getByText('Choose a reason')).toBeInTheDocument()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('marks details as required when the API says so (Other), and checks it before sending', async () => {
    const user = userEvent.setup()
    renderListingReport()
    const dialog = await openDialog(user)

    await user.click(within(dialog).getByRole('radio', { name: 'Other' }))
    const details = within(dialog).getByRole('textbox', { name: 'Details (required)' })
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    expect(within(dialog).getByText("Tell us what's wrong")).toBeInTheDocument()
    expect(details).toHaveAttribute('aria-invalid', 'true')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('sends the report, closes the dialog and thanks the student in place of the link', async () => {
    const user = userEvent.setup()
    createMock.mockResolvedValue({ id: 'r1' })
    renderListingReport()
    const dialog = await openDialog(user)

    await user.click(within(dialog).getByRole('radio', { name: 'Asking for money' }))
    await user.type(within(dialog).getByRole('textbox', { name: /Details/ }), '  Wants Rs 500 for the notes  ')
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    expect(createMock).toHaveBeenCalledWith({
      targetType: 'listing',
      targetId: LISTING_ID,
      reason: 'money',
      details: 'Wants Rs 500 for the notes',
    })
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Thanks for reporting. A moderator will review it.')
    expect(status).toHaveFocus() // focus isn't lost when the link disappears
    expect(screen.queryByRole('button', { name: 'Report listing' })).not.toBeInTheDocument()
    expect(dialog).not.toHaveAttribute('open')
  })

  it('reports a person with the exchange as context, without details when none were typed', async () => {
    const user = userEvent.setup()
    createMock.mockResolvedValue({ id: 'r2' })
    render(
      <ReportAction target={{ type: 'user', id: 'ali-1', exchangeId: 'ex-1' }} label="Report Ali" title="Report Ali" />,
    )

    await user.click(screen.getByRole('button', { name: 'Report Ali' }))
    const dialog = screen.getByRole('dialog', { name: 'Report Ali' })
    await user.click(await within(dialog).findByRole('radio', { name: /Harassment/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    expect(createMock).toHaveBeenCalledWith({
      targetType: 'user',
      targetId: 'ali-1',
      reason: 'harassment',
      exchangeId: 'ex-1',
    })
  })

  it('treats "already reported" as done, in the API\'s words', async () => {
    const user = userEvent.setup()
    createMock.mockRejectedValue(
      new ApiError(409, 'ALREADY_REPORTED', 'You already reported this. A moderator will look at it.'),
    )
    renderListingReport()
    const dialog = await openDialog(user)

    await user.click(within(dialog).getByRole('radio', { name: 'Spam or scam' }))
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'You already reported this. A moderator will look at it.',
    )
  })

  it("shows the API's field message under Details and keeps what was typed", async () => {
    const user = userEvent.setup()
    createMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', {
        issues: [{ field: 'details', message: 'Add a bit more detail (at least 10 characters)' }],
      }),
    )
    renderListingReport()
    const dialog = await openDialog(user)

    await user.click(within(dialog).getByRole('radio', { name: 'Spam or scam' }))
    await user.type(within(dialog).getByRole('textbox', { name: /Details/ }), 'spam')
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    expect(await within(dialog).findByText('Add a bit more detail (at least 10 characters)')).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: /Details/ })).toHaveValue('spam')
    expect(dialog).toHaveAttribute('open')
  })

  it('keeps the dialog open with an error when the report could not be sent', async () => {
    const user = userEvent.setup()
    createMock.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
    renderListingReport()
    const dialog = await openDialog(user)

    await user.click(within(dialog).getByRole('radio', { name: 'Spam or scam' }))
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    expect(await within(dialog).findByText("Your report wasn't sent")).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: 'Spam or scam' })).toBeChecked()
  })

  it('Cancel closes without sending, and the next opening starts empty', async () => {
    const user = userEvent.setup()
    renderListingReport()
    let dialog = await openDialog(user)

    await user.click(within(dialog).getByRole('radio', { name: 'Spam or scam' }))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(dialog).not.toHaveAttribute('open')
    expect(createMock).not.toHaveBeenCalled()

    dialog = await openDialog(user)
    expect(within(dialog).getByRole('radio', { name: 'Spam or scam' })).not.toBeChecked()
  })

  it('offers a retry when the reasons fail to load', async () => {
    const user = userEvent.setup()
    vi.mocked(loadReportOptions)
      .mockReset()
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server."))
      .mockResolvedValue(REPORT_OPTIONS)
    renderListingReport()

    await user.click(screen.getByRole('button', { name: 'Report listing' }))
    const dialog = screen.getByRole('dialog', { name: 'Report this listing' })
    expect(await within(dialog).findByText("We couldn't load the reasons")).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Send report' })).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Try again' }))
    expect(await within(dialog).findByRole('radio', { name: 'Spam or scam' })).toBeInTheDocument()
  })
})
