import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useLoader } from './useLoader'

// A promise we can resolve by hand, to control the order answers arrive in.
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

describe('useLoader', () => {
  it('keeps the previous data available while the next request loads', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    const loads: Record<string, Promise<string>> = { a: first.promise, b: second.promise }
    const { result, rerender } = renderHook(({ key }) => useLoader(key, () => loads[key]!), { initialProps: { key: 'a' } })

    await act(async () => first.resolve('page 1'))
    expect(result.current.state).toEqual({ status: 'ready', data: 'page 1' })

    rerender({ key: 'b' })
    expect(result.current.state).toEqual({ status: 'loading' })
    expect(result.current.previousData).toBe('page 1') // shown dimmed meanwhile

    await act(async () => second.resolve('page 2'))
    expect(result.current.state).toEqual({ status: 'ready', data: 'page 2' })
    expect(result.current.previousData).toBeUndefined()
  })

  it('ignores a slow answer to an old request', async () => {
    const slow = deferred<string>()
    const fast = deferred<string>()
    const loads: Record<string, Promise<string>> = { old: slow.promise, new: fast.promise }
    const { result, rerender } = renderHook(({ key }) => useLoader(key, () => loads[key]!), { initialProps: { key: 'old' } })

    rerender({ key: 'new' })
    await act(async () => fast.resolve('new results'))
    await act(async () => slow.resolve('old results')) // arrives late

    await waitFor(() => expect(result.current.state).toEqual({ status: 'ready', data: 'new results' }))
  })
})
