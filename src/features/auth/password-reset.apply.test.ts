// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetPassword } from './password-reset'

const answer = (response: Response | (() => Promise<Response>)) => {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('resetPassword', () => {
  it('posts the token and the new password to the staff reset endpoint, with the CSRF header', async () => {
    document.cookie = 'bp_csrf=tok; path=/'
    const fetchMock = answer(new Response(null, { status: 204 }))

    expect(await resetPassword('abc123', 'una-clave-nueva-1')).toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/password/reset')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok')
    expect(JSON.parse(init.body as string)).toEqual({
      token: 'abc123',
      new_password: 'una-clave-nueva-1',
    })
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it.each([
    [400, 'invalid'],
    [410, 'expired'],
    [403, 'no-access'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('maps %i to %s', async (status, kind) => {
    answer(json(status, { error: { code: 'x' } }))

    expect(await resetPassword('abc123', 'una-clave-nueva-1')).toEqual({ ok: false, kind })
  })

  it('reads the reasons of a weak password and passes them on, as codes', async () => {
    answer(json(422, { error: { code: 'weak_password', reasons: ['too_short', 'no_digit'] } }))

    expect(await resetPassword('abc123', 'corta')).toEqual({
      ok: false,
      kind: 'weak',
      reasons: ['too_short', 'no_digit'],
    })
  })

  it('a weak password without reasons still counts as weak', async () => {
    answer(json(422, { error: { code: 'weak_password' } }))

    expect(await resetPassword('abc123', 'corta')).toEqual({ ok: false, kind: 'weak', reasons: [] })
  })

  it('reports a network failure', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(await resetPassword('abc123', 'una-clave-nueva-1')).toEqual({
      ok: false,
      kind: 'network',
    })
  })
})
