// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useCompactLayout } from './use-compact'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the compact layout switch', () => {
  it('is the desktop layout where the browser cannot answer the width query', () => {
    const { result } = renderHook(() => useCompactLayout())

    expect(result.current).toBe(false)
  })

  it('is the compact layout below the desktop breakpoint', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))

    const { result } = renderHook(() => useCompactLayout())

    expect(result.current).toBe(true)
  })
})
