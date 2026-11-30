// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { LIVE_REFRESH_MS, useLiveResource } from './use-live-resource'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function setup() {
  const load = vi.fn(() => Promise.resolve('ok'))
  const hook = renderHook(() => useLiveResource(load))
  return { load, ...hook }
}

describe('a block that keeps itself current', () => {
  it('loads once at the start', async () => {
    const { load } = setup()
    await act(async () => {})
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('loads again every refresh period', async () => {
    const { load } = setup()
    await act(async () => {})

    await act(async () => {
      vi.advanceTimersByTime(LIVE_REFRESH_MS)
    })
    await act(async () => {
      vi.advanceTimersByTime(LIVE_REFRESH_MS)
    })

    expect(load).toHaveBeenCalledTimes(3)
  })

  it('loads again when the tab becomes visible', async () => {
    const { load } = setup()
    await act(async () => {})

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(load).toHaveBeenCalledTimes(2)
  })

  it('does not load again while the tab is hidden', async () => {
    const { load } = setup()
    await act(async () => {})
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(LIVE_REFRESH_MS)
    })

    expect(load).toHaveBeenCalledTimes(1)
  })

  it('stops loading once the block leaves the page', async () => {
    const { load, unmount } = setup()
    await act(async () => {})
    unmount()

    await act(async () => {
      vi.advanceTimersByTime(LIVE_REFRESH_MS * 3)
    })

    expect(load).toHaveBeenCalledTimes(1)
  })
})
