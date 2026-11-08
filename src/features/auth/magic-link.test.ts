// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestMagicLink, verifyMagicCode, verifyMagicLink } from './magic-link'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const SESSION_BODY = {
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role: 'kitchen' },
}

const SESSION = {
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role: 'kitchen' },
}

function answer(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('requestMagicLink', () => {
  it('posts the email and the remember flag to the request endpoint, with the CSRF header', async () => {
    document.cookie = 'bp_csrf=tok; path=/'
    const fetchMock = answer(new Response(null, { status: 202 }))

    expect(await requestMagicLink(' ana@praza.es ', true)).toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/magic-link')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok')
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'ana@praza.es',
      remember_device: true,
    })
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('treats every 202 the same, whether or not the account exists', async () => {
    answer(new Response(null, { status: 202 }))
    const known = await requestMagicLink('ana@praza.es', false)
    answer(new Response(null, { status: 202 }))
    const unknown = await requestMagicLink('nadie@praza.es', false)

    expect(known).toEqual(unknown)
    expect(known).toEqual({ ok: true })
  })

  it('reports a rate limit', async () => {
    answer(json(429))

    expect(await requestMagicLink('ana@praza.es', false)).toEqual({
      ok: false,
      kind: 'rate-limited',
    })
  })

  it.each([500, 503])('reports a server error on a %i answer', async (status) => {
    answer(json(status))

    expect(await requestMagicLink('ana@praza.es', false)).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a network failure when the API cannot be reached', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(await requestMagicLink('ana@praza.es', false)).toEqual({
      ok: false,
      kind: 'network',
    })
  })

  it('reports another refusal as rejected, with no server text', async () => {
    answer(json(400, { error: { message: 'server internals' } }))

    const outcome = await requestMagicLink('ana@praza.es', false)
    expect(outcome).toEqual({ ok: false, kind: 'rejected' })
    expect(JSON.stringify(outcome)).not.toContain('server internals')
  })
})

describe('verifyMagicLink', () => {
  it('sends the token in the body and returns the session on 200', async () => {
    const fetchMock = answer(json(200, SESSION_BODY))

    expect(await verifyMagicLink('abc123')).toEqual({ ok: true, session: SESSION })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/magic-link/verify')
    expect(JSON.parse(init.body as string)).toEqual({ token: 'abc123' })
  })

  it.each([
    [400, 'invalid'],
    [410, 'expired'],
    [403, 'no-access'],
    [429, 'rate-limited'],
  ])('maps %i to %s', async (status, kind) => {
    answer(json(status))

    expect(await verifyMagicLink('abc123')).toEqual({ ok: false, kind })
  })

  it('reports a server error on any other answer, or a 200 without a session', async () => {
    answer(json(500))
    expect(await verifyMagicLink('abc123')).toEqual({ ok: false, kind: 'server' })

    answer(json(200, { nope: true }))
    expect(await verifyMagicLink('abc123')).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a network failure', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(await verifyMagicLink('abc123')).toEqual({ ok: false, kind: 'network' })
  })

  it('never stores the token in browser storage', async () => {
    answer(json(200, SESSION_BODY))

    await verifyMagicLink('abc123')

    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(document.cookie).not.toContain('abc123')
  })
})

describe('verifyMagicCode', () => {
  it('sends the email and the six digits, and returns the session on 200', async () => {
    const fetchMock = answer(json(200, SESSION_BODY))

    expect(await verifyMagicCode(' ana@praza.es ', '123456')).toEqual({
      ok: true,
      session: SESSION,
    })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/magic-link/verify')
    expect(JSON.parse(init.body as string)).toEqual({ email: 'ana@praza.es', code: '123456' })
  })

  it('reports the attempts left on a wrong code', async () => {
    answer(json(400, { error: { code: 'invalid_code' }, attempts_left: 2 }))

    expect(await verifyMagicCode('ana@praza.es', '000000')).toEqual({
      ok: false,
      kind: 'invalid-code',
      attemptsLeft: 2,
    })
  })

  it('reports zero attempts left when the API does not say how many', async () => {
    answer(json(400, { error: { code: 'invalid_code' } }))

    expect(await verifyMagicCode('ana@praza.es', '000000')).toEqual({
      ok: false,
      kind: 'invalid-code',
      attemptsLeft: 0,
    })
  })

  it.each([
    [410, 'expired'],
    [403, 'no-access'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('maps %i to %s', async (status, kind) => {
    answer(json(status))

    expect(await verifyMagicCode('ana@praza.es', '123456')).toEqual({ ok: false, kind })
  })

  it('reports a network failure', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(await verifyMagicCode('ana@praza.es', '123456')).toEqual({ ok: false, kind: 'network' })
  })

  it('never stores the code in browser storage', async () => {
    answer(json(400, { error: { code: 'invalid_code' }, attempts_left: 1 }))

    await verifyMagicCode('ana@praza.es', '123456')

    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })
})
