import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  INVALID_CREDENTIALS_MESSAGE,
  LOGIN_PATH,
  RATE_LIMIT_MESSAGE,
  REJECTED_MESSAGE,
  UNAVAILABLE_MESSAGE,
  login,
} from './api'

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl'

afterEach(() => {
  vi.unstubAllGlobals()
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
  it('posts the credentials as JSON to the staff login endpoint, with cookies', async () => {
    const fetchMock = stubFetch(reply(200, { token: JWT }))

    await login('ana@praza.es', 'una-clave-larga-1')

    expect(LOGIN_PATH).toBe('/api/v1/staff/auth/login')
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(LOGIN_PATH)
    const init = initOf(fetchMock)
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', Accept: 'application/json' })
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'ana@praza.es',
      password: 'una-clave-larga-1',
    })
  })

  it('sends the email trimmed and the password untouched', async () => {
    const fetchMock = stubFetch(reply(200, { token: JWT }))

    await login('  ana@praza.es  ', '  clave con espacios  ')

    expect(JSON.parse(initOf(fetchMock).body as string)).toEqual({
      email: 'ana@praza.es',
      password: '  clave con espacios  ',
    })
  })

  it('gives the request a timeout signal', async () => {
    const fetchMock = stubFetch(reply(200, { token: JWT }))

    await login('ana@praza.es', 'una-clave-larga-1')

    expect(initOf(fetchMock).signal).toBeInstanceOf(AbortSignal)
  })
})

describe('login success', () => {
  it.each([
    ['a top-level token', { token: JWT }],
    ['a top-level accessToken', { accessToken: JWT, expiresIn: 900 }],
    ['a token nested one level down', { data: { token: JWT, staff: { id: 1 } } }],
  ])('returns the JWT found in %s', async (_label, body) => {
    stubFetch(reply(200, body))

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({ ok: true, token: JWT })
  })

  it.each([
    ['no token at all', { staff: { id: 1 } }],
    ['a token that is not a JWT', { token: 'not-a-jwt' }],
    ['a token that is not a string', { token: 12345 }],
    ['an empty object', {}],
    ['a JSON null', null],
    ['an array', [JWT]],
  ])('treats a 200 with %s as a failed sign-in', async (_label, body) => {
    stubFetch(reply(200, body))

    expect(await login('ana@praza.es', 'una-clave-larga-1')).toEqual({
      ok: false,
      message: UNAVAILABLE_MESSAGE,
    })
  })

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
