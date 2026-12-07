// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useScrollLock } from './scroll-lock'

const scrollTo = vi.fn()

beforeEach(() => {
  vi.stubGlobal('scrollTo', scrollTo)
  vi.stubGlobal('scrollY', 120)
})
afterEach(() => {
  vi.unstubAllGlobals()
  scrollTo.mockReset()
  document.body.removeAttribute('style')
})

describe('the page scroll lock', () => {
  it('does nothing while inactive', () => {
    renderHook(() => useScrollLock(false))

    expect(document.body.style.position).toBe('')
  })

  it('freezes the page where it is while active', () => {
    renderHook(() => useScrollLock(true))

    expect(document.body.style.position).toBe('fixed')
    expect(document.body.style.top).toBe('-120px')
    expect(document.body.style.width).toBe('100%')
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('restores the styles and the scroll position when it stops', () => {
    document.body.style.overflow = 'auto'
    const { rerender } = renderHook(({ active }) => useScrollLock(active), {
      initialProps: { active: true },
    })

    rerender({ active: false })

    expect(document.body.style.position).toBe('')
    expect(document.body.style.top).toBe('')
    expect(document.body.style.overflow).toBe('auto')
    expect(scrollTo).toHaveBeenCalledWith(0, 120)
  })

  it('restores the page when the component goes away', () => {
    const { unmount } = renderHook(() => useScrollLock(true))

    unmount()

    expect(document.body.style.position).toBe('')
    expect(scrollTo).toHaveBeenCalledWith(0, 120)
  })

  it('locks again after a restore', () => {
    const { rerender } = renderHook(({ active }) => useScrollLock(active), {
      initialProps: { active: true },
    })
    rerender({ active: false })
    rerender({ active: true })

    expect(document.body.style.position).toBe('fixed')
  })
})
