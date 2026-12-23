// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { json } from '../../test/bar-api'
import { useFlags } from './use-flags'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('is off only for a flag that is turned off', async () => {
  const items = [{ key: 'a', enabled: false }, { key: 'b', enabled: true }, null]
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => json({ items })()),
  )
  const { result } = renderHook(() => useFlags())
  expect(result.current('a')).toBe(true)
  await waitFor(() => expect(result.current('a')).toBe(false))
  expect(result.current('b')).toBe(true)
  expect(result.current('c')).toBe(true)
})

it('stays on when the flags cannot be read', async () => {
  const fetcher = vi.fn(async () => json({})())
  vi.stubGlobal('fetch', fetcher)
  const { result } = renderHook(() => useFlags())
  await waitFor(() => expect(fetcher).toHaveBeenCalled())
  await Promise.resolve()
  expect(result.current('a')).toBe(true)
})
