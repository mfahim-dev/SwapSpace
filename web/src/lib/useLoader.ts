import { useCallback, useEffect, useRef, useState } from 'react'

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: unknown }

// Loads data for a screen and tracks loading / ready / error, with a retry.
// `key` decides when to load again (e.g. the listing id or the page number).
//
// Each result is stored together with the request it answers. "Loading" isn't stored at
// all: it simply means "no result for the CURRENT request yet". So a slow answer to an
// old request (e.g. page 1 arriving after the user moved to page 2) is never shown.
export function useLoader<T>(key: string, load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ request: string; state: LoadState<T> } | null>(null)
  const request = `${key}#${attempt}`

  // Always call the latest `load` without reloading just because the function changed.
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  useEffect(() => {
    let current = true
    loadRef.current().then(
      (data) => current && setResult({ request, state: { status: 'ready', data } }),
      (error: unknown) => current && setResult({ request, state: { status: 'error', error } }),
    )
    return () => {
      current = false
    }
  }, [request])

  const state: LoadState<T> = result?.request === request ? result.state : { status: 'loading' }
  // While a NEW request loads, the last successful data (e.g. the previous search results),
  // so a screen can keep showing it dimmed instead of flashing an empty spinner.
  const previousData = state.status === 'loading' && result?.state.status === 'ready' ? result.state.data : undefined
  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  // Replace the data after a successful action (e.g. archive returns the updated listing).
  const setData = useCallback((data: T) => setResult({ request, state: { status: 'ready', data } }), [request])

  return { state, previousData, reload, setData }
}
