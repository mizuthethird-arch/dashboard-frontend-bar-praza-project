// @vitest-environment jsdom
import { useContext } from 'react'
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DashboardServices, USE_MOCK_API } from './api/services'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('the default services', () => {
  it('answers from the live API unless the build sets VITE_API_MOCK to true', () => {
    expect(USE_MOCK_API).toBe(false)
  })

  it('opens the console stream through the browser socket, and stops it', () => {
    const sockets: string[] = []
    class SocketStub {
      onmessage: unknown = null
      onclose: unknown = null
      constructor(url: string) {
        sockets.push(url)
      }
      close() {}
    }
    vi.stubGlobal('WebSocket', SocketStub)

    const { result } = renderHook(() => useContext(DashboardServices))
    const stop = result.current.connect({ onEvent: () => {} })

    expect(sockets).toHaveLength(1)
    expect(sockets[0]).toMatch(/\/api\/v1\/console\/stream$/)
    stop()
  })
})

describe('the live services', () => {
  it('calls the staff API when the build sets VITE_API_MOCK to false', async () => {
    vi.stubEnv('VITE_API_MOCK', 'false')
    vi.resetModules()
    const fresh = await import('./api/services')

    expect(fresh.USE_MOCK_API).toBe(false)
    vi.resetModules()
  })
})
