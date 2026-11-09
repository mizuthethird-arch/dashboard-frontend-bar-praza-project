// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setPin } from './pin-set'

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

describe('setPin', () => {
  it('puts the new PIN to the staff endpoint, with the CSRF header, and nothing else', async () => {
    document.cookie = 'bp_csrf=tok; path=/'
    const fetchMock = answer(new Response(null, { status: 204 }))

    expect(await setPin('4821')).toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/me/pin')
    expect(init.method).toBe('PUT')
    expect(init.credentials).toBe('include')
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok')
    expect(JSON.parse(init.body as string)).toEqual({ new_pin: '4821' })
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('maps a weak PIN to its reasons, read as codes', async () => {
    answer(json(422, { error: { code: 'weak_pin', reasons: ['sequential'] } }))

    expect(await setPin('1234')).toEqual({ ok: false, kind: 'weak', reasons: ['sequential'] })
  })

  it('a weak PIN without reasons is still weak', async () => {
    answer(json(422, { error: { code: 'weak_pin' } }))

    expect(await setPin('0000')).toEqual({ ok: false, kind: 'weak', reasons: [] })
  })

  it.each([
    [403, 'pin-session'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('maps %i to %s', async (status, kind) => {
    answer(json(status))

    expect(await setPin('4821')).toEqual({ ok: false, kind })
  })

  it('reports a network failure', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(await setPin('4821')).toEqual({ ok: false, kind: 'network' })
  })

  it('never keeps the PIN in browser storage', async () => {
    answer(new Response(null, { status: 204 }))

    await setPin('4821')

    expect(localStorage.length + sessionStorage.length).toBe(0)
  })
})
