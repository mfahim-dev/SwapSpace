import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { HomePage } from './HomePage'

describe('HomePage', () => {
  it('shows the landing page to visitors', () => {
    renderWithAuth(<HomePage />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Share what you know. Exchange what you need.')
    // The prototype's two hero actions, plus joining with a campus email.
    expect(screen.getByRole('link', { name: 'Browse resources' })).toHaveAttribute('href', '/listings')
    expect(screen.getByRole('link', { name: 'Offer something' })).toHaveAttribute('href', '/post')
    expect(screen.getByRole('link', { name: 'Join with campus email' })).toHaveAttribute('href', '/signup')
    // Honest trust copy (DESIGN.md §7.7), and no illustration pretending to be a photo.
    expect(screen.getByText(/signals, not guarantees/)).toBeInTheDocument()
    expect(screen.getByText('Example of an exchange on SwapSpace')).toBeInTheDocument()
  })

  it('searches from the home page', async () => {
    const user = userEvent.setup()
    renderWithAuth(<HomePage />, { session: SIGNED_IN, account: { status: 'ready', profile: { ...SARA, displayName: 'Sara K.' } } })

    await user.type(screen.getByRole('searchbox', { name: 'Search listings and needs' }), 'sql joins')
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByTestId('location')).toHaveTextContent('/listings?q=sql%20joins')
  })

  it('asks new users to finish their profile', () => {
    renderWithAuth(<HomePage />, { session: SIGNED_IN, account: { status: 'ready', profile: SARA } })

    expect(screen.getByRole('heading', { name: 'Welcome, sara.test' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up profile' })).toHaveAttribute('href', '/profile')
  })

  it('greets users by display name and hides the setup prompt once done', () => {
    renderWithAuth(<HomePage />, {
      session: SIGNED_IN,
      account: { status: 'ready', profile: { ...SARA, displayName: 'Sara K.' } },
    })

    expect(screen.getByRole('heading', { name: 'Welcome, Sara K.' })).toBeInTheDocument()
    expect(screen.queryByText('Finish setting up your profile')).not.toBeInTheDocument()
  })

  it('shows just the email under the welcome (registration numbers in capitals), no "Signed in as"', () => {
    renderWithAuth(<HomePage />, {
      session: SIGNED_IN,
      account: { status: 'ready', profile: { ...SARA, email: 'fa23-bcs-084@cuiatd.edu.pk', displayName: 'Sara K.' } },
    })

    expect(screen.getByText('FA23-BCS-084@cuiatd.edu.pk')).toBeInTheDocument()
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument()
  })
})
