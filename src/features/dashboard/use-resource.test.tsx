// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { ApiError } from './api/client'
import { useResource } from './use-resource'

afterEach(cleanup)

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  let reject: (reason: unknown) => void = () => {}
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

describe('the data of one block', () => {
  it('shows the answer once it arrives, and is loading until then', async () => {
    const answer = deferred<string>()
    const { result } = renderHook(() => useResource(() => answer.promise))

    expect(result.current.loading).toBe(true)
    await act(async () => answer.resolve('ok'))

    expect(result.current.data).toBe('ok')
    expect(result.current.loading).toBe(false)
  })

  it('keeps the answer on screen while a reload is in flight', async () => {
    let calls = 0
    const next = deferred<string>()
    const { result } = renderHook(() =>
      useResource(() => {
        calls += 1
        return calls === 1 ? Promise.resolve('first') : next.promise
      }),
    )
    await waitFor(() => expect(result.current.data).toBe('first'))

    act(() => result.current.reload())

    expect(result.current.data).toBe('first')
    expect(result.current.loading).toBe(true)
    await act(async () => next.resolve('second'))
    expect(result.current.data).toBe('second')
  })

  it('keeps the last good answer when a reload fails, and reports the failure', async () => {
    let calls = 0
    const { result } = renderHook(() =>
      useResource(() => {
        calls += 1
        return calls === 1 ? Promise.resolve('first') : Promise.reject(new ApiError('network'))
      }),
    )
    await waitFor(() => expect(result.current.data).toBe('first'))

    act(() => result.current.reload())

    await waitFor(() => expect(result.current.error?.kind).toBe('network'))
    expect(result.current.data).toBe('first')
  })

  it('reports a failure that is not an API error as a server failure', async () => {
    const { result } = renderHook(() => useResource(() => Promise.reject(new Error('boom'))))

    await waitFor(() => expect(result.current.error?.kind).toBe('server'))
    expect(result.current.data).toBeUndefined()
  })

  it('drops the old answer when its key changes, and loads for the new key', async () => {
    const { result, rerender } = renderHook(
      ({ category }: { category: string }) =>
        useResource(() => Promise.resolve(`items:${category}`), category),
      { initialProps: { category: 'raciones' } },
    )
    await waitFor(() => expect(result.current.data).toBe('items:raciones'))

    rerender({ category: 'postres' })

    expect(result.current.data).toBeUndefined()
    await waitFor(() => expect(result.current.data).toBe('items:postres'))
  })

  it('takes a new value from the page without a request', async () => {
    const { result } = renderHook(() => useResource(() => Promise.resolve(1)))
    await waitFor(() => expect(result.current.data).toBe(1))

    act(() => result.current.update(2))

    expect(result.current.data).toBe(2)
  })

  it('ignores an answer that arrives after the block has left the page', async () => {
    const answer = deferred<string>()
    const { result, unmount } = renderHook(() => useResource(() => answer.promise))

    unmount()
    await act(async () => answer.resolve('late'))

    expect(result.current.data).toBeUndefined()
  })
})

describe('the data of one block, when the key changes or the block leaves', () => {
  it('shows no old answer when the new key fails', async () => {
    const { result, rerender } = renderHook(
      ({ category }: { category: string }) =>
        useResource(
          () =>
            category === 'raciones' ? Promise.resolve('items') : Promise.reject(new Error('down')),
          category,
        ),
      { initialProps: { category: 'raciones' } },
    )
    await waitFor(() => expect(result.current.data).toBe('items'))

    rerender({ category: 'postres' })

    await waitFor(() => expect(result.current.error?.kind).toBe('server'))
    expect(result.current.data).toBeUndefined()
  })

  it('does not reload-keep an answer from a key that is no longer shown', async () => {
    const pending = deferred<string>()
    const { result, rerender } = renderHook(
      ({ category }: { category: string }) =>
        useResource(
          () => (category === 'raciones' ? Promise.resolve('items') : pending.promise),
          category,
        ),
      { initialProps: { category: 'raciones' } },
    )
    await waitFor(() => expect(result.current.data).toBe('items'))

    rerender({ category: 'postres' })
    act(() => result.current.reload())

    expect(result.current.data).toBeUndefined()
    expect(result.current.loading).toBe(true)
    await act(async () => pending.resolve('postres'))
    expect(result.current.data).toBe('postres')
  })

  it('ignores a failure that arrives after the block has left the page', async () => {
    const answer = deferred<string>()
    const { result, unmount } = renderHook(() => useResource(() => answer.promise))

    unmount()
    await act(async () => answer.reject(new ApiError('network')))

    expect(result.current.error).toBeUndefined()
  })
})
