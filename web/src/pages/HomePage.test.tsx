import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderWithAuth, SARA, SIGNED_IN } from '../test/renderWithAuth'
import { HomePage } from './HomePage'

describe('HomePage', () => {
  it('shows the landing page to visitors', () => {
    renderWithAuth(<HomePage />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('What you need is already on campus.')
    // Everything past this page needs a campus account, so the hero actions are joining and
    // learning more, not links that would bounce a visitor to a login.
    expect(screen.getAllByRole('link', { name: 'Join with campus email' })[0]).toHaveAttribute('href', '/signup')
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: /See how it works/ })).toHaveAttribute('href', '#how')
    // Honest trust copy (DESIGN.md §8.7); the tagline moved to the closing panel.
    expect(screen.getByText(/signal, not a safety guarantee/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: /Share what you know/ })).toBeInTheDocument()
    // The product stage is one labelled picture; its sample cards are hidden from screen readers.
    expect(screen.getByRole('img', { name: /Sample screen/ })).toBeInTheDocument()
    expect(screen.getByText('Sample data, shown the way it looks in the app.')).toBeInTheDocument()
  })

  it('lets visitors pick an exchange mode on the landing and reads its meaning', async () => {
    const user = userEvent.setup()
    renderWithAuth(<HomePage />)
    const lend = screen.getByRole('button', { name: 'Lend' })
    await user.click(lend)
    expect(lend).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Swap' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('asks new users to finish their profile', () => {
    renderWithAuth(<HomePage />, { session: SIGNED_IN, account: { status: 'ready', profile: SARA } })

    expect(screen.getByRole('heading', { name: 'Welcome back, sara.test' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up profile' })).toHaveAttribute('href', '/profile')
  })

  it('greets users by display name and hides the setup prompt once done', () => {
    renderWithAuth(<HomePage />, {
      session: SIGNED_IN,
      account: {
        status: 'ready',
        profile: {
          ...SARA,
          displayName: 'Sara K.',
          campus: { id: 'c', slug: 'dhamtour', name: 'Dhamtour', description: null },
        },
      },
    })

    expect(screen.getByRole('heading', { name: 'Welcome back, Sara K.' })).toBeInTheDocument()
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
