// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attempt, csrfToken } from './http'

// The CSRF cookie is set by GET /csrf. A POST must never go out without the header.
function clearCookies(): void {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]?.trim()
    if (name) document.cookie = `${name}=; Max-Age=0; path=/`
  }
}

describe('attempt: CSRF for POST', () => {
  beforeEach(() => {
    clearCookies()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearCookies()
  })

  it('fetches /csrf first when the bp_csrf cookie is missing, then sends its value', async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = []
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      const headers = (init.headers ?? {}) as Record<string, string>
      calls.push({ url, headers })
      if (url.endsWith('/csrf')) {
        document.cookie = 'bp_csrf=fresh-token; path=/'
        return new Response(null, { status: 204 })
      }
      return new Response(null, { status: 202 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await attempt('/magic-link', { method: 'POST' })

    expect(result).toBeInstanceOf(Response)
    expect(calls.map((c) => c.url)).toEqual([
      '/api/v1/staff/auth/csrf',
      '/api/v1/staff/auth/magic-link',
    ])
    expect(calls[1]?.headers['X-CSRF-Token']).toBe('fresh-token')
  })

  it('does not fetch /csrf again when the cookie is already there', async () => {
    document.cookie = 'bp_csrf=existing-token; path=/'
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
      async () => new Response(null, { status: 202 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await attempt('/magic-link', { method: 'POST' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const init = fetchMock.mock.calls[0]?.[1]
    expect((init?.headers as Record<string, string>)['X-CSRF-Token']).toBe('existing-token')
  })

  it('does not touch the CSRF cookie for GET', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
      async () => new Response(null, { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await attempt('/me', { method: 'GET' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/staff/auth/me')
  })

  it('reports a network failure while fetching /csrf as network', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    await expect(attempt('/magic-link', { method: 'POST' })).resolves.toBe('network')
  })
})

describe('csrfToken', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reads the __Host-bp_csrf cookie the API sets over https', () => {
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('theme=dark; __Host-bp_csrf=host-token')
    expect(csrfToken()).toBe('host-token')
  })

  it('reads the plain bp_csrf cookie the API sets over http', () => {
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('bp_csrf=plain-token')
    expect(csrfToken()).toBe('plain-token')
  })
})
