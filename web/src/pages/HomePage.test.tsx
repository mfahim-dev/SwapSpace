import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { HomePage } from './HomePage'

describe('HomePage', () => {
  it('shows the landing page to visitors', () => {
    renderWithAuth(<HomePage />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Share what you know. Exchange what you need.')
    expect(screen.getAllByRole('link', { name: /Create your account|Get started/ }).length).toBeGreaterThan(0)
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
