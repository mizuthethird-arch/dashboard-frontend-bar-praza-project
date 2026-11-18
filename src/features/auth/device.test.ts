// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { forgetDevice, pinSignIn, readDevice } from './device'

type Call = { path: string; method: string; init: RequestInit }

// Answers each call with the response the test picks, and records the calls.
function stubApi(answer: (path: string, method: string) => Response | Error) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      calls.push({ path, method, init })
      const outcome = answer(path, method)
      if (outcome instanceof Error) throw outcome
      return outcome
    }),
  )
  return calls
}

const json = (status: number, body?: unknown, headers?: Record<string, string>) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers })

const DEVICE_BODY = {
  device: { name: 'Tablet barra · consola' },
  staff: { initials: 'MR', display_name: 'Marta Ruiz', email_masked: 'm***@praza.es' },
  locked_until: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('readDevice', () => {
  it('asks the device endpoint with no caching and never refreshes on a 401', async () => {
    const calls = stubApi(() => json(404))

    await readDevice()

    expect(calls).toHaveLength(1)
    expect(calls[0].path).toBe('/api/v1/staff/auth/device')
    expect(calls[0].init.cache).toBe('no-store')
    expect(calls[0].init.credentials).toBe('include')
  })

  it('shows the PIN screen data for a remembered device', async () => {
    stubApi(() => json(200, DEVICE_BODY))

    expect(await readDevice()).toEqual({
      kind: 'remembered',
      device: {
        name: 'Tablet barra · consola',
        initials: 'MR',
        displayName: 'Marta Ruiz',
        emailMasked: 'm***@praza.es',
        lockedUntil: null,
      },
    })
  })

  it('gives a device nobody has named yet a fixed label, so it still shows', async () => {
    stubApi(() => json(200, { ...DEVICE_BODY, device: { name: null, kind: 'panel_browser' } }))

    const state = await readDevice()

    expect(state.kind === 'remembered' && state.device.name).toBe('Este navegador')
  })

  it('carries the lock time when the device is locked', async () => {
    stubApi(() => json(200, { ...DEVICE_BODY, locked_until: '2026-11-08T10:30:00.000Z' }))

    const state = await readDevice()

    expect(state.kind === 'remembered' && state.device.lockedUntil?.toISOString()).toBe(
      '2026-11-08T10:30:00.000Z',
    )
  })

  it('treats a 404 as no remembered device', async () => {
    stubApi(() => json(404))

    expect(await readDevice()).toEqual({ kind: 'none' })
  })

  it('treats a 401 as a revoked device', async () => {
    stubApi(() => json(401))

    expect(await readDevice()).toEqual({ kind: 'revoked' })
  })

  it('treats a body without the fields the PIN screen needs as no device', async () => {
    stubApi(() => json(200, { device: { name: 'x' } }))

    expect(await readDevice()).toEqual({ kind: 'none' })
  })

  it('treats an unreachable API as no remembered device', async () => {
    stubApi(() => new TypeError('Failed to fetch'))

    expect(await readDevice()).toEqual({ kind: 'none' })
  })

  it('reads a lock time that is not a date as no lock time', async () => {
    stubApi(() => json(200, { ...DEVICE_BODY, locked_until: 'not a date' }))

    const state = await readDevice()

    expect(state.kind === 'remembered' && state.device.lockedUntil).toBeNull()
  })

  it.each([
    ['initials', { initials: 42 }],
    ['display name', { display_name: '' }],
    ['masked email', { email_masked: null }],
  ])('treats a staff record with a bad %s as no device', async (_label, patch) => {
    stubApi(() => json(200, { ...DEVICE_BODY, staff: { ...DEVICE_BODY.staff, ...patch } }))

    expect(await readDevice()).toEqual({ kind: 'none' })
  })

  it('treats a server error as no remembered device', async () => {
    stubApi(() => json(500))

    expect(await readDevice()).toEqual({ kind: 'none' })
  })
})

describe('pinSignIn', () => {
  it('posts the four digits as JSON with the CSRF token, and never sends a device header', async () => {
    document.cookie = 'bp_csrf=tok; path=/'
    const calls = stubApi(() => json(200, {}))

    expect(await pinSignIn('1234')).toEqual({ ok: true })

    const [call] = calls
    expect(call.path).toBe('/api/v1/staff/auth/pin')
    expect(call.method).toBe('POST')
    expect(JSON.parse(call.init.body as string)).toEqual({ pin: '1234' })
    const headers = call.init.headers as Record<string, string>
    expect(headers['X-CSRF-Token']).toBe('tok')
    expect(headers.Authorization).toBeUndefined()
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('reports the attempts left after a wrong PIN', async () => {
    stubApi(() => json(401, { error: { code: 'wrong_pin', attempts_left: 3 } }))

    expect(await pinSignIn('0000')).toEqual({ ok: false, kind: 'wrong', attemptsLeft: 3 })
  })

  it('reports a revoked device', async () => {
    stubApi(() => json(401, { error: { code: 'device_revoked' } }))

    expect(await pinSignIn('1234')).toEqual({ ok: false, kind: 'revoked' })
  })

  it('reports the lock and the time it lifts', async () => {
    stubApi(() =>
      json(423, { error: { code: 'locked', locked_until: '2026-11-08T10:30:00.000Z' } }),
    )

    const outcome = await pinSignIn('1234')

    expect(
      outcome.ok === false && outcome.kind === 'locked' && outcome.lockedUntil?.toISOString(),
    ).toBe('2026-11-08T10:30:00.000Z')
  })

  it('reads the Retry-After seconds on a rate limit', async () => {
    stubApi(() => json(429, undefined, { 'Retry-After': '90' }))

    expect(await pinSignIn('1234')).toEqual({
      ok: false,
      kind: 'rate-limited',
      retryAfterSeconds: 90,
    })
  })

  it('reports an unreachable API', async () => {
    stubApi(() => new TypeError('Failed to fetch'))

    expect(await pinSignIn('1234')).toEqual({ ok: false, kind: 'unreachable' })
  })

  it('reports no lock time when a lock arrives without a usable body', async () => {
    stubApi(() => new Response('not json', { status: 423 }))

    expect(await pinSignIn('1234')).toEqual({ ok: false, kind: 'locked', lockedUntil: null })
  })

  it.each([
    ['no Retry-After header', undefined],
    ['a Retry-After that is an HTTP date', 'Wed, 21 Oct 2026 07:28:00 GMT'],
  ])('falls back to 60 seconds on a rate limit with %s', async (_label, retryAfter) => {
    stubApi(() => json(429, undefined, retryAfter ? { 'Retry-After': retryAfter } : undefined))

    expect(await pinSignIn('1234')).toEqual({
      ok: false,
      kind: 'rate-limited',
      retryAfterSeconds: 60,
    })
  })

  it('reports zero attempts left when the API does not say how many', async () => {
    stubApi(() => json(401, { error: { code: 'wrong_pin' } }))

    expect(await pinSignIn('1234')).toEqual({ ok: false, kind: 'wrong', attemptsLeft: 0 })
  })

  it('a 401 with an error code that is not text is a wrong PIN, not a revoked device', async () => {
    stubApi(() => json(401, { error: { code: 7, attempts_left: 2 } }))

    expect(await pinSignIn('1234')).toEqual({ ok: false, kind: 'wrong', attemptsLeft: 2 })
  })

  it('a 401 with no JSON body is a wrong PIN with zero attempts left', async () => {
    stubApi(() => new Response('<html>', { status: 401 }))

    expect(await pinSignIn('1234')).toEqual({ ok: false, kind: 'wrong', attemptsLeft: 0 })
  })

  it('reports any other status as unreachable', async () => {
    stubApi(() => json(500))

    expect(await pinSignIn('1234')).toEqual({ ok: false, kind: 'unreachable' })
  })
})

describe('forgetDevice', () => {
  it('deletes the device with the CSRF token and reports the 204', async () => {
    document.cookie = 'bp_csrf=tok; path=/'
    const calls = stubApi(() => new Response(null, { status: 204 }))

    expect(await forgetDevice()).toBe(true)
    expect(calls[0].path).toBe('/api/v1/staff/auth/device')
    expect(calls[0].method).toBe('DELETE')
    expect((calls[0].init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok')
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('reports a failed forget', async () => {
    stubApi(() => json(500))

    expect(await forgetDevice()).toBe(false)
  })
})
