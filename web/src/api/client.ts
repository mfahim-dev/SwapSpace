import { API_ORIGIN } from '../config'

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

/**
 * Calls the API and returns the parsed JSON.
 * `path` is relative to the API origin, e.g. "/health" or "/api/v1/listings".
 * Statuses listed in `acceptStatuses` are returned as data instead of thrown.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  acceptStatuses: number[] = [],
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_ORIGIN}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
    })
  } catch {
    // fetch only throws when the server can't be reached at all.
    throw new ApiError(0, 'NETWORK_ERROR', "Can't reach the SwapSpace server. Check your connection and try again.")
  }

  const body: unknown = await response.json().catch(() => null)

  if (response.ok || acceptStatuses.includes(response.status)) {
    return body as T
  }

  const error = (body as ErrorBody | null)?.error
  throw new ApiError(
    response.status,
    error?.code ?? 'UNKNOWN_ERROR',
    error?.message ?? `Request failed with status ${response.status}`,
    error?.details,
  )
}
