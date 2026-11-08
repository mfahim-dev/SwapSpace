import { ApiError } from '../api/client'

// The API's message for an ApiError (already written for users), a safe generic one otherwise.
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'
}
