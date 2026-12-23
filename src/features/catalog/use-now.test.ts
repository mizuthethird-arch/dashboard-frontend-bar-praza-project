// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useNow } from './use-now'

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-19T10:59:30Z') }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('changes when each minute starts', () => {
  const { result } = renderHook(() => useNow())
  act(() => vi.advanceTimersByTime(29_999))
  expect(result.current.toISOString()).toBe('2026-12-19T10:59:30.000Z')
  act(() => vi.advanceTimersByTime(1))
  expect(result.current.toISOString()).toBe('2026-12-19T11:00:00.000Z')
  act(() => vi.advanceTimersByTime(60_000))
  expect(result.current.toISOString()).toBe('2026-12-19T11:01:00.000Z')
})

it('stops with the screen', () => {
  const { unmount } = renderHook(() => useNow())
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})
