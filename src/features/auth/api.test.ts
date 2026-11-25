// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  INVALID_CREDENTIALS_MESSAGE,
  LOGIN_PATH,
  RATE_LIMIT_MESSAGE,
  REJECTED_MESSAGE,
  UNAVAILABLE_MESSAGE,
  login,
  toSession,
} from './api'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}

beforeEach(() => {
  document.cookie = 'bp_csrf=login-token; path=/'
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'bp_csrf=; Max-Age=0; path=/'
})

function reply(status: number, body?: unknown, raw?: string) {
  return new Response(raw ?? (body === undefined ? null : JSON.stringify(body)), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function stubFetch(...responses: Array<Response | Error>) {
  const fetchMock = vi.fn(async () => {
    const next = responses.shift() as Response | Error
    if (next instanceof Error) throw next
    return next
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const initOf = (fetchMock: ReturnType<typeof stubFetch>) =>
  (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]

describe('login request', () => {
  it('asks GET /csrf first when bp_csrf is missing and sends the new token', async () => {
    document.cookie = 'bp_csrf=; Max-Age=0; path=/'
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/csrf')) {
        document.cookie = 'bp_csrf=fresh-token; path=/'
        return reply(204)
      }
      return reply(200, SESSION)
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await login('ana@praza.es', 'una-clave-larga-1')

    expect(result.ok).toBe(true)
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>
    expect(calls[0][0]).toBe('/api/v1/staff/auth/csrf')
    expect(calls[1][0]).toBe(LOGIN_PATH)
    expect((calls[1][1].headers as Record<string, string>)['X-CSRF-Token']).toBe('fresh-token')
  })

  it('posts the credentials as JSON to the staff login endpoint, with cookies', async () => {
    const fetchMock = stubFetch(reply(200, SESSION))

    await login('ana@praza.es', 'una-clave-larga-1')

    expect(LOGIN_PATH).toBe('/api/v1/staff/auth/login')
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(LOGIN_PATH)
    const init = initOf(fetchMock)
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-Token': 'login-token',
    })
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'ana@praza.es',
      password: 'una-clave-larga-1',
      remember_device: false,
    })
  })

  it('sends remember_device as true when the visitor ticked the box', async () => {
    const fetchMock = stubFetch(reply(200, SESSION))

    await login('ana@praza.es', 'una-clave-larga-1', true)

    expect(JSON.parse(initOf(fetchMock).body as string)).toMatchObject({ remember_device: true })
  })

  it('sends the email trimmed and the password untouched', async () => {
    const fetchMock = stubFetch(reply(200, SESSION))

    await login('  ana@praza.es  ', '  clave con espacios  ')

    expect(JSON.parse(initOf(fetchMock).body as string)).toEqual({
      email: 'ana@praza.es',
      password: '  clave con espacios  ',
      remember_device: false,
    })
  })

  it('gives the request a timeout signal', async () => {
    const fetchMock = stubFetch(reply(200, SESSION))

    await login('ana@praza.es', 'una-clave-larga-1')

    expect(initOf(fetchMock).signal).toBeInstanceOf(AbortSignal)
  })
})

describe('login success', () => {
  it('returns the user and the staff membership the API answers with', async () => {
    stubFetch(reply(200, SESSION))

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({ ok: true, session: SESSION })
  })

  it('keeps only the profile fields it knows', async () => {
    stubFetch(
      reply(200, {
        user: { ...SESSION.user, passwordHash: 'x', extra: 1 },
        staff: { ...SESSION.staff, internal: true },
        debug: 'x',
      }),
    )

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({ ok: true, session: SESSION })
  })

  it.each([
    ['the user', { staff: SESSION.staff }],
    ['the staff membership', { user: SESSION.user }],
    ['both', {}],
    ['a user that is not an object', { user: 'ana', staff: SESSION.staff }],
    ['a staff membership that is not an object', { user: SESSION.user, staff: [] }],
    ['a JSON null', null],
    ['an array', [SESSION]],
  ])('treats a 200 without %s as a failed sign-in', async (_label, body) => {
    stubFetch(reply(200, body))

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({
      ok: false,
      message: UNAVAILABLE_MESSAGE,
    })
  })

  it.each([
    ['user', 'id'],
    ['user', 'email'],
    ['user', 'displayName'],
    ['staff', 'id'],
    ['staff', 'venueId'],
    ['staff', 'role'],
  ] as const)(
    'treats a 200 whose %s %s is missing, empty or not text as failed',
    async (part, field) => {
      for (const value of [undefined, '', 42]) {
        stubFetch(reply(200, { ...SESSION, [part]: { ...SESSION[part], [field]: value } }))

        expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({
          ok: false,
          message: UNAVAILABLE_MESSAGE,
        })
      }
    },
  )

  it('treats a 200 with a body that is not JSON as a failed sign-in', async () => {
    stubFetch(reply(200, undefined, '<html>proxy error</html>'))

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({
      ok: false,
      message: UNAVAILABLE_MESSAGE,
    })
  })
})

describe('login failure', () => {
  it.each([
    [401, INVALID_CREDENTIALS_MESSAGE, true],
    [400, REJECTED_MESSAGE, true],
    [403, REJECTED_MESSAGE, true],
    [404, REJECTED_MESSAGE, true],
    [429, RATE_LIMIT_MESSAGE, false],
    [500, UNAVAILABLE_MESSAGE, false],
    [502, UNAVAILABLE_MESSAGE, false],
    [503, UNAVAILABLE_MESSAGE, false],
  ])(
    'maps status %i to a fixed message (blaming the typed data: %s)',
    async (status, message, invalidInput) => {
      stubFetch(reply(status, { error: { code: 'X', message: 'server detail' } }))

      const result = await login('ana@praza.es', 'una-clave-larga-1')

      expect(result).toEqual(
        invalidInput ? { ok: false, message, invalidInput } : { ok: false, message },
      )
    },
  )

  it('never shows what the server said', async () => {
    stubFetch(reply(401, { error: { code: 'NO_SUCH_STAFF', message: 'ana@praza.es not found' } }))

    const result = await login('ana@praza.es', 'una-clave-larga-1')

    expect(JSON.stringify(result)).not.toMatch(/NO_SUCH_STAFF|not found/)
  })

  it('survives an error response that is not JSON', async () => {
    stubFetch(reply(500, undefined, 'Internal Server Error'))

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({
      ok: false,
      message: UNAVAILABLE_MESSAGE,
    })
  })

  it.each([
    ['a network failure', new TypeError('Failed to fetch')],
    ['a timeout', new DOMException('signal timed out', 'TimeoutError')],
    ['an abort', new DOMException('aborted', 'AbortError')],
  ])('turns %s into the unavailable message', async (_label, error) => {
    stubFetch(error)

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({
      ok: false,
      message: UNAVAILABLE_MESSAGE,
    })
  })

  it('keeps the four messages distinct, Spanish and free of internals', () => {
    const messages = [
      INVALID_CREDENTIALS_MESSAGE,
      RATE_LIMIT_MESSAGE,
      REJECTED_MESSAGE,
      UNAVAILABLE_MESSAGE,
    ]

    expect(new Set(messages).size).toBe(4)
    for (const message of messages) {
      expect(message).not.toMatch(/existe|registrad|stack|trace|error:|status|\d{3}/i)
    }
  })
})

describe('the session GET /me answers with', () => {
  const ME = {
    user: SESSION.user,
    staff_member: { id: 's-1', venueId: 'v-1' },
    role: 'owner',
    role_name: 'Encargado',
    display_name: 'Encargado Test',
    permissions: ['orders.view'],
    has_pin: true,
  }

  it('reads into the same session a login gives', () => {
    expect(toSession(ME)).toEqual({
      user: SESSION.user,
      staff: { id: 's-1', venueId: 'v-1', role: 'owner' },
    })
  })

  it('is refused when the role is missing, not text, or too long', () => {
    expect(toSession({ ...ME, role: undefined })).toBeUndefined()
    expect(toSession({ ...ME, role: 7 })).toBeUndefined()
    expect(toSession({ ...ME, role: 'x'.repeat(33) })).toBeUndefined()
  })

  it('is refused when the staff member has a field that is not text', () => {
    expect(toSession({ ...ME, staff_member: { id: 's-1', venueId: 4 } })).toBeUndefined()
    expect(toSession({ ...ME, staff_member: 'not an object' })).toBeUndefined()
  })
})
