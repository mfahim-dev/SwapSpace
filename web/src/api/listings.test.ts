import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMyListings, labelFor, loadListingMeta, resetListingMetaCache } from './listings'

// Fake the network at the fetch level, so the real apiFetch + these helpers are tested.
vi.mock('../auth/session', () => ({
  getAccessToken: vi.fn().mockResolvedValue('test-token'),
  refreshAccessToken: vi.fn(),
}))

const fetchMock = vi.fn()

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  resetListingMetaCache()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getMyListings', () => {
  it('asks for the first active page without extra parameters', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 }))

    await getMyListings()

    expect(fetchMock.mock.calls[0]![0]).toMatch(/\/api\/v1\/me\/listings$/)
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe('Bearer test-token')
  })

  it('adds status and page to the query string', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ items: [], page: 2, limit: 20, total: 0, totalPages: 1 }))

    await getMyListings({ status: 'archived', page: 2 })

    expect(fetchMock.mock.calls[0]![0]).toMatch(/\/api\/v1\/me\/listings\?status=archived&page=2$/)
  })
})

describe('loadListingMeta', () => {
  it('loads categories and options once and shares the result', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/categories') ? jsonResponse({ items: [{ id: 'c1' }] }) : jsonResponse({ types: [] }),
    )

    const first = await loadListingMeta()
    const second = await loadListingMeta()

    expect(first).toBe(second)
    expect(first.categories).toEqual([{ id: 'c1' }])
    expect(fetchMock).toHaveBeenCalledTimes(2) // one call per endpoint, not per screen
  })

  it('forgets a failed load, so "Try again" really tries again', async () => {
    // A new Response per call: a response body can only be read once.
    fetchMock.mockRejectedValueOnce(new TypeError('offline')).mockImplementation(async () => jsonResponse({ items: [] }))

    await expect(loadListingMeta()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    await expect(loadListingMeta()).resolves.toBeDefined()
  })
})

describe('labelFor', () => {
  const options = [{ value: 'free_help', label: 'Free help', description: '' }]

  it("returns the API's label", () => {
    expect(labelFor(options, 'free_help')).toBe('Free help')
  })

  it('falls back to the raw value for something new from the API, never a blank', () => {
    expect(labelFor(options, 'group_study')).toBe('group_study')
  })
})
