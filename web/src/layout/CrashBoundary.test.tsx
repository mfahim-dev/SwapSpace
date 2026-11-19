import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CrashBoundary } from './CrashBoundary'

function Broken(): never {
  throw new Error('render failed')
}

describe('CrashBoundary', () => {
  it('shows a way out instead of a blank page when a page crashes', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {}) // React logs the crash
    render(
      <CrashBoundary>
        <Broken />
      </CrashBoundary>,
    )
    quiet.mockRestore()

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on this page')
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/')
  })

  it('renders the page normally when nothing breaks', () => {
    render(
      <CrashBoundary>
        <p>All good</p>
      </CrashBoundary>,
    )
    expect(screen.getByText('All good')).toBeInTheDocument()
  })
})
