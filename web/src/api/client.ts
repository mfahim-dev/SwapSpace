import { API_ORIGIN } from '../config'
import { getAccessToken, refreshAccessToken } from '../auth/session'

// Every failed call becomes an ApiError, so screens handle errors in one way.
// It mirrors the API's error format: { "error": { "code", "message", "details" } }
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: unknown }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown // sent as JSON
  // A file sent as-is (e.g. a cropped photo); its own type becomes the Content-Type.
  file?: Blob
  // Send the signed-in user's token as "Authorization: Bearer <jwt>".
  auth?: boolean
  // Statuses returned as data instead of thrown (e.g. 503 from /health still has a report).
  acceptStatuses?: number[]
}

async function send(path: string, options: ApiRequestOptions, token: string | null) {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.file) headers['Content-Type'] = options.file.type
  if (token) headers.Authorization = `Bearer ${token}`

  try {
    return await fetch(`${API_ORIGIN}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.file ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    })
  } catch {
    // fetch only throws when the server can't be reached at all.
    throw new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server. Check your connection and try again.")
  }
}

async function readError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ErrorBody | null
  return new ApiError(
    response.status,
    body?.error?.code ?? 'UNKNOWN_ERROR',
    body?.error?.message ?? `Request failed with status ${response.status}`,
    body?.error?.details,
  )
}

/**
 * Calls the API and returns the parsed JSON.
 * `path` is relative to the API origin, e.g. "/health" or "/api/v1/me".
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const token = options.auth ? await getAccessToken() : null
  if (options.auth && !token) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in to continue.')
  }

  let response = await send(path, options, token)

  // The token expired between Supabase's automatic refreshes: refresh once and retry.
  if (options.auth && response.status === 401) {
    const error = await readError(response.clone())
    if (error.code === 'TOKEN_EXPIRED') {
      const fresh = await refreshAccessToken()
      if (fresh) response = await send(path, options, fresh)
    }
  }

  if (response.ok || options.acceptStatuses?.includes(response.status)) {
    return (await response.json().catch(() => null)) as T
  }
  throw await readError(response)
}
