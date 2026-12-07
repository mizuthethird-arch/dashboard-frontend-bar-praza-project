// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { EXIT_MS, useExitMotion } from './exit-motion'

const stubMotion = (reduce: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduce }))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the exit motion', () => {
  it('marks the modal as leaving and finishes after the motion', () => {
    stubMotion(false)
    const onDone = vi.fn()
    const { result } = renderHook(() => useExitMotion(onDone))

    act(() => result.current.exit())
    expect(result.current.leaving).toBe(true)
    expect(onDone).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('stops leaving once finished, so the modal can open and close again', () => {
    stubMotion(false)
    const onDone = vi.fn()
    const { result } = renderHook(() => useExitMotion(onDone))

    act(() => result.current.exit())
    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(result.current.leaving).toBe(false)

    act(() => result.current.exit())
    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(onDone).toHaveBeenCalledTimes(2)
  })

  it('finishes at once with reduced motion', () => {
    stubMotion(true)
    const onDone = vi.fn()
    const { result } = renderHook(() => useExitMotion(onDone))

    act(() => result.current.exit())

    expect(onDone).toHaveBeenCalledTimes(1)
    expect(result.current.leaving).toBe(false)
  })

  it('finishes at once when the preference is unknown', () => {
    vi.stubGlobal('matchMedia', undefined)
    const onDone = vi.fn()
    const { result } = renderHook(() => useExitMotion(onDone))

    act(() => result.current.exit())

    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('ignores a second exit while leaving', () => {
    stubMotion(false)
    const onDone = vi.fn()
    const { result } = renderHook(() => useExitMotion(onDone))

    act(() => result.current.exit())
    act(() => result.current.exit())
    act(() => vi.advanceTimersByTime(EXIT_MS * 2))

    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('does not finish after it is removed', () => {
    stubMotion(false)
    const onDone = vi.fn()
    const { result, unmount } = renderHook(() => useExitMotion(onDone))

    act(() => result.current.exit())
    unmount()
    vi.advanceTimersByTime(EXIT_MS)

    expect(onDone).not.toHaveBeenCalled()
  })
})
