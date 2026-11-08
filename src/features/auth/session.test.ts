// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { endSession, isSignedIn, redirectIfSignedIn, requireSession } from './session'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'

type Call = { path: string; method: string; init: RequestInit }

// Answers each auth call with the status the test picks (or fails it), and records the calls.
function stubApi(answer: (path: string, method: string) => number | Error) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      calls.push({ path, method, init })
      const outcome = answer(path, method)
      if (outcome instanceof Error) throw outcome
      return new Response(null, { status: outcome })
    }),
  )
  return calls
}

// Where a loader sends the visitor, or null when it lets them through.
async function redirectedTo(loader: () => Promise<unknown>) {
  try {
    await loader()
  } catch (thrown) {
    return (thrown as Response).headers.get('Location')
  }
  return null
}

const headerOf = (call: Call, name: string) => (call.init.headers as Record<string, string>)[name]

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

describe('isSignedIn', () => {
  it('asks GET /me with the cookies, and is signed in on 200', async () => {
    const calls = stubApi(() => 200)

    expect(await isSignedIn()).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].path).toBe('/api/v1/staff/auth/me')
    expect(calls[0].method).toBe('GET')
    expect(calls[0].init.credentials).toBe('include')
  })

  it('refreshes once on 401, then asks /me again', async () => {
    // The first /me is refused, the refresh is accepted, the second /me is a 200.
    const answers = [401, 204, 200]
    const calls = stubApi(() => answers.shift() ?? 500)

    expect(await isSignedIn()).toBe(true)
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      'GET /api/v1/staff/auth/me',
      'POST /api/v1/staff/auth/refresh',
      'GET /api/v1/staff/auth/me',
    ])
  })

  it('is signed out when the refresh is refused, and does not ask /me again', async () => {
    const calls = stubApi(() => 401)

    expect(await isSignedIn()).toBe(false)
    expect(calls.filter((call) => call.path.endsWith('/me'))).toHaveLength(1)
  })

  it('is signed out when /me is still 401 after a successful refresh', async () => {
    stubApi((path) => (path.endsWith('/refresh') ? 204 : 401))

    expect(await isSignedIn()).toBe(false)
  })

  it('does not try a refresh on any answer other than 401', async () => {
    const calls = stubApi(() => 500)

    expect(await isSignedIn()).toBe(false)
    expect(calls.map((call) => call.method)).toEqual(['GET'])
  })

  it('is signed out when the API cannot be reached', async () => {
    stubApi(() => new TypeError('Failed to fetch'))

    expect(await isSignedIn()).toBe(false)
  })

  it('sends the CSRF token from the bp_csrf cookie on the refresh, decoded', async () => {
    document.cookie = 'bp_csrf=abc%3Ddef; path=/'
    const calls = stubApi((path) => (path.endsWith('/me') ? 401 : 204))

    await isSignedIn()
    const refresh = calls.find((call) => call.path.endsWith('/refresh')) as Call
    expect(headerOf(refresh, 'X-CSRF-Token')).toBe('abc=def')
  })

  it('sends an empty CSRF token when the cookie is missing', async () => {
    const calls = stubApi(() => 401)

    await isSignedIn()
    const refresh = calls.find((call) => call.path.endsWith('/refresh')) as Call
    expect(headerOf(refresh, 'X-CSRF-Token')).toBe('')
  })

  it('keeps nothing in browser storage', async () => {
    stubApi(() => 200)

    await isSignedIn()

    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })
})

describe('route guards', () => {
  it('sends a signed-out visitor from a protected route to the login page', async () => {
    stubApi(() => 401)

    expect(await redirectedTo(requireSession)).toBe(LOGIN_ROUTE)
  })

  it('lets a signed-in visitor through a protected route', async () => {
    stubApi(() => 200)

    expect(await redirectedTo(requireSession)).toBeNull()
  })

  it('sends a signed-in visitor from the login page to the dashboard', async () => {
    stubApi(() => 200)

    expect(await redirectedTo(redirectIfSignedIn)).toBe(DASHBOARD_ROUTE)
  })

  it('lets a signed-out visitor see the login page', async () => {
    stubApi(() => 401)

    expect(await redirectedTo(redirectIfSignedIn)).toBeNull()
  })
})

describe('endSession', () => {
  it('posts to logout with the CSRF token, and the cookies go with it', async () => {
    document.cookie = 'bp_csrf=tok; path=/'
    const calls = stubApi(() => 204)

    await endSession()

    expect(calls).toHaveLength(1)
    expect(calls[0].path).toBe('/api/v1/staff/auth/logout')
    expect(calls[0].method).toBe('POST')
    expect(calls[0].init.credentials).toBe('include')
    expect(headerOf(calls[0], 'X-CSRF-Token')).toBe('tok')
  })

  it('resolves even when the API cannot be reached, so the visitor can still leave', async () => {
    stubApi(() => new TypeError('Failed to fetch'))

    await expect(endSession()).resolves.toBeUndefined()
  })
})
