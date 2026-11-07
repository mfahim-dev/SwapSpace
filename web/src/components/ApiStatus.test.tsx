import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiStatus } from './ApiStatus'

function mockFetchResponse(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ApiStatus', () => {
  it('shows loading, then API online and database connected', async () => {
    mockFetchResponse(200, { status: 'ok', database: 'connected', uptimeSeconds: 5, timestamp: '' })

    render(<ApiStatus />)

    expect(screen.getByText('Checking the server…')).toBeInTheDocument()
    expect(await screen.findByText('Online')).toBeInTheDocument()
    expect(screen.getByText('Connected')).toBeInTheDocument()
  })

  it('shows degraded when the API is up but the database is not (503)', async () => {
    mockFetchResponse(503, { status: 'degraded', database: 'unreachable', uptimeSeconds: 5, timestamp: '' })

    render(<ApiStatus />)

    expect(await screen.findByText('Degraded')).toBeInTheDocument()
    expect(screen.getByText('Unreachable')).toBeInTheDocument()
  })

  it('shows a helpful message when the server is unreachable, and can retry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    render(<ApiStatus />)

    expect(await screen.findByText(/Can't reach the SwapSpace server/)).toBeInTheDocument()

    mockFetchResponse(200, { status: 'ok', database: 'connected', uptimeSeconds: 5, timestamp: '' })
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))

    expect(await screen.findByText('Online')).toBeInTheDocument()
  })
})
