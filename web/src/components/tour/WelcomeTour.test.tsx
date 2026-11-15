import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MyProfile } from '../../api/me'
import { openWelcomeTour } from '../../lib/welcomeTour'
import { renderWithAuth, SARA, SIGNED_IN } from '../../test/renderWithAuth'
import { WelcomeTour } from './WelcomeTour'

const KEY = `swapspace-tour-seen-${SARA.id}`
const COMPLETE: MyProfile = { ...SARA, displayName: 'Sara Khan', campus: { id: 'c1', slug: 'dhamtour', name: 'Dhamtour', description: null } }

function renderTour(profile: MyProfile = COMPLETE) {
  return renderWithAuth(<WelcomeTour />, { session: SIGNED_IN, account: { status: 'ready', profile } })
}

beforeEach(() => localStorage.clear())

describe('WelcomeTour', () => {
  it('greets a first-time student by first name and walks through the steps', async () => {
    renderTour()

    expect(screen.getByRole('heading', { name: 'Welcome to SwapSpace, Sara' })).toBeInTheDocument()
    expect(screen.getByText('1 of 6')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { name: 'First, a little about you' })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('1 of 6')).toBeInTheDocument()
  })

  it('ends with Start browsing for a complete profile and remembers that it was seen', async () => {
    renderTour()
    for (let i = 0; i < 5; i++) await userEvent.click(screen.getByRole('button', { name: 'Next' }))

    const finish = screen.getByRole('link', { name: 'Start browsing' })
    expect(finish).toHaveAttribute('href', '/listings')
    await userEvent.click(finish)
    expect(localStorage.getItem(KEY)).toBe('yes')
  })

  it('points to the profile when name or campus is missing', async () => {
    renderTour(SARA)
    for (let i = 0; i < 5; i++) await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('link', { name: 'Set up my profile' })).toHaveAttribute('href', '/profile')
  })

  it('can be skipped, stays closed afterwards, and comes back from "Take the tour"', async () => {
    renderTour()
    await userEvent.click(screen.getByRole('button', { name: 'Skip the tour' }))
    expect(screen.queryByRole('heading', { name: /Welcome to SwapSpace/ })).not.toBeInTheDocument()
    expect(localStorage.getItem(KEY)).toBe('yes')

    openWelcomeTour()
    expect(await screen.findByRole('heading', { name: 'Welcome to SwapSpace, Sara' })).toBeInTheDocument()
  })

  it('is not shown again to someone who has seen it', () => {
    localStorage.setItem(KEY, 'yes')
    renderTour()
    expect(screen.queryByRole('heading', { name: /Welcome to SwapSpace/ })).not.toBeInTheDocument()
  })
})
