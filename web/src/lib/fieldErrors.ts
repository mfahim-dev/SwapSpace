import { ApiError } from '../api/client'

// The API's 400 messages for the given fields, e.g. { note: "Add an internal note (at least
// 10 characters)…" }, so a form shows each one under its field. Null when the error isn't a
// validation error about any of these fields (show it as a general message instead).
export function fieldErrorsOf<F extends string>(err: unknown, fields: readonly F[]): Partial<Record<F, string>> | null {
  if (!(err instanceof ApiError) || err.code !== 'VALIDATION_ERROR') return null
  const issues = (err.details as { issues?: { field: string | null; message: string }[] } | undefined)?.issues ?? []
  const found: Partial<Record<F, string>> = {}
  for (const issue of issues) {
    const field = fields.find((f) => f === issue.field)
    if (field && !found[field]) found[field] = issue.message
  }
  return Object.keys(found).length > 0 ? found : null
}
