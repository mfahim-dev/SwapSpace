import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAccessToken, refreshAccessToken } from '../auth/session'
import { apiFetch, ApiError } from './client'

vi.mock('../auth/session', () => ({ getAccessToken: vi.fn(), refreshAccessToken: vi.fn() }))
const getAccessTokenMock = vi.mocked(getAccessToken)
const refreshAccessTokenMock = vi.mocked(refreshAccessToken)

const fetchMock = vi.fn()
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
  getAccessTokenMock.mockReset()
  refreshAccessTokenMock.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status })
}
function headersOfCall(n: number) {
  return (fetchMock.mock.calls[n]![1] as RequestInit).headers as Record<string, string>
}

describe('apiFetch', () => {
  it('sends "Authorization: Bearer <token>" for signed-in calls', async () => {
    getAccessTokenMock.mockResolvedValue('token-123')
    fetchMock.mockResolvedValue(json(200, { ok: true }))

    await apiFetch('/api/v1/me', { auth: true })

    expect(headersOfCall(0).Authorization).toBe('Bearer token-123')
  })

  it('never sends a token to public endpoints', async () => {
    getAccessTokenMock.mockResolvedValue('token-123')
    fetchMock.mockResolvedValue(json(200, {}))

    await apiFetch('/api/v1/auth/config')

    expect(headersOfCall(0).Authorization).toBeUndefined()
    expect(getAccessTokenMock).not.toHaveBeenCalled()
  })

  it('sends JSON bodies with the right content type', async () => {
    getAccessTokenMock.mockResolvedValue('t')
    fetchMock.mockResolvedValue(json(200, {}))

    await apiFetch('/api/v1/me', { method: 'PATCH', body: { displayName: 'Sara' }, auth: true })

    const init = fetchMock.mock.calls[0]![1] as RequestInit
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe('{"displayName":"Sara"}')
    expect(headersOfCall(0)['Content-Type']).toBe('application/json')
  })

  it('fails with UNAUTHENTICATED without calling the API when there is no session', async () => {
    getAccessTokenMock.mockResolvedValue(null)

    await expect(apiFetch('/api/v1/me', { auth: true })).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refreshes once and retries when the API says TOKEN_EXPIRED', async () => {
    getAccessTokenMock.mockResolvedValue('old-token')
    refreshAccessTokenMock.mockResolvedValue('new-token')
    fetchMock
      .mockResolvedValueOnce(json(401, { error: { code: 'TOKEN_EXPIRED', message: 'expired' } }))
      .mockResolvedValueOnce(json(200, { id: 'me' }))

    await expect(apiFetch('/api/v1/me', { auth: true })).resolves.toEqual({ id: 'me' })
    expect(headersOfCall(1).Authorization).toBe('Bearer new-token')
  })

  it('does not retry other 401s', async () => {
    getAccessTokenMock.mockResolvedValue('bad')
    fetchMock.mockResolvedValue(json(401, { error: { code: 'INVALID_TOKEN', message: 'Invalid access token' } }))

    await expect(apiFetch('/api/v1/me', { auth: true })).rejects.toMatchObject({ code: 'INVALID_TOKEN' })
    expect(refreshAccessTokenMock).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('turns API errors into ApiError with code, message and details', async () => {
    getAccessTokenMock.mockResolvedValue('t')
    fetchMock.mockResolvedValue(
      json(400, { error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid', details: { issues: [] } } }),
    )

    const error = await apiFetch('/api/v1/me', { auth: true }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR', details: { issues: [] } })
  })

  it('reports an unreachable server as NETWORK_ERROR', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(apiFetch('/health')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })
})
