// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createPairingCode,
  loadDevices,
  PAIRING_KINDS,
  revokeDevice,
  type PairingKind,
} from './devices'

type Call = { path: string; init: RequestInit }

// Answers every call with the response the test gives, and records the calls.
function stubApi(answer: () => Response) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      calls.push({ path, init })
      return answer()
    }),
  )
  return calls
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const ID = '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f'
const OTHER_ID = '0b9d6f3a-2c1e-4f5a-8b7c-9d0e1f2a3b4c'
const guidOf = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
const ROW = {
  id: ID,
  name: 'Tablet barra',
  kind: 'console_tablet',
  online: true,
  last_seen_at: '2026-11-29T10:00:00.000Z',
  created_at: '2026-11-01T09:00:00.000Z',
  revoked: false,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadDevices', () => {
  it('asks the API for the list with the visitor cookies and without a cache', async () => {
    const calls = stubApi(() => json(200, { devices: [ROW] }))

    await loadDevices()

    expect(calls).toHaveLength(1)
    expect(calls[0].path).toBe('/api/v1/devices')
    expect(calls[0].init.cache).toBe('no-store')
  })

  it('maps each row to the fields the page shows', async () => {
    stubApi(() =>
      json(200, {
        devices: [
          ROW,
          {
            ...ROW,
            id: OTHER_ID,
            name: null,
            kind: 'staff_phone',
            online: false,
            last_seen_at: null,
            revoked: true,
          },
        ],
      }),
    )

    expect(await loadDevices()).toEqual({
      ok: true,
      devices: [
        {
          id: ID,
          name: 'Tablet barra',
          kind: 'console_tablet',
          online: true,
          lastSeenAt: new Date('2026-11-29T10:00:00.000Z'),
          revoked: false,
        },
        {
          id: OTHER_ID,
          name: null,
          kind: 'staff_phone',
          online: false,
          lastSeenAt: null,
          revoked: true,
        },
      ],
    })
  })

  it('answers an empty list as an empty list', async () => {
    stubApi(() => json(200, { devices: [] }))

    expect(await loadDevices()).toEqual({ ok: true, devices: [] })
  })

  it('accepts exactly as many rows as the page can show', async () => {
    const rows = Array.from({ length: 100 }, (_, index) => ({ ...ROW, id: guidOf(index) }))
    stubApi(() => json(200, { devices: rows }))

    const outcome = await loadDevices()

    expect(outcome.ok && outcome.devices).toHaveLength(100)
  })

  it.each([
    ['a body with no list', {}],
    ['a list that is not an array', { devices: 'Tablet barra' }],
    ['a row with a malformed id', { devices: [{ ...ROW, id: 'nope' }] }],
    ['a row with a name over 80 characters', { devices: [{ ...ROW, name: 'x'.repeat(81) }] }],
    ['a row with a blank name', { devices: [{ ...ROW, name: '   ' }] }],
    ['a row with an unreadable last signal', { devices: [{ ...ROW, last_seen_at: 'ayer' }] }],
    ['a row with no kind', { devices: [{ ...ROW, kind: '' }] }],
    ['a row whose online flag is not a boolean', { devices: [{ ...ROW, online: 'yes' }] }],
    ['two rows with the same id', { devices: [ROW, ROW] }],
    [
      'more rows than the page can show',
      { devices: Array.from({ length: 101 }, (_, index) => ({ ...ROW, id: guidOf(index) })) },
    ],
  ])('refuses the whole list when it has %s', async (_label, body) => {
    stubApi(() => json(200, body))

    expect(await loadDevices()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('refuses an answer that is not JSON', async () => {
    stubApi(() => new Response('<html>', { status: 200 }))

    expect(await loadDevices()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('answers %i as %s', async (status, kind) => {
    stubApi(() => json(status, { error: { code: 'refused' } }))

    expect(await loadDevices()).toMatchObject({ ok: false, error: { kind } })
  })

  it('answers a call that never reached the API as a network failure', async () => {
    stubApi(() => {
      throw new TypeError('Failed to fetch')
    })

    expect(await loadDevices()).toMatchObject({ ok: false, error: { kind: 'network' } })
  })

  it('answers a call that timed out as a network failure', async () => {
    stubApi(() => {
      throw new DOMException('timed out', 'TimeoutError')
    })

    expect(await loadDevices()).toMatchObject({ ok: false, error: { kind: 'network' } })
  })
})

describe('revokeDevice', () => {
  it('deletes the device by its id with the CSRF header and the visitor cookies', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))

    expect(await revokeDevice(ID, 'proof')).toEqual({ ok: true })

    expect(calls[0].path).toBe(`/api/v1/devices/${ID}`)
    expect(calls[0].init.method).toBe('DELETE')
    expect((calls[0].init.headers as Record<string, string>)['X-CSRF-Token']).toBe('test-csrf')
  })

  it('counts a device the API no longer has as disconnected', async () => {
    stubApi(() => new Response(null, { status: 404 }))

    expect(await revokeDevice(ID, 'proof')).toEqual({ ok: true })
  })

  it('refuses an id that is not a uuid before any call is made', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))

    expect(await revokeDevice('../devices', 'proof')).toMatchObject({
      ok: false,
      error: { kind: 'invalid' },
    })
    expect(calls).toHaveLength(0)
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('answers %i as %s', async (status, kind) => {
    stubApi(() => json(status))

    expect(await revokeDevice(ID, 'proof')).toMatchObject({ ok: false, error: { kind } })
  })

  it('answers a call that never reached the API as a network failure', async () => {
    stubApi(() => {
      throw new TypeError('Failed to fetch')
    })

    expect(await revokeDevice(ID, 'proof')).toMatchObject({ ok: false, error: { kind: 'network' } })
  })
})

describe('createPairingCode', () => {
  const ISSUED = { code: '482917', expires_at: '2026-11-29T10:10:00.000Z' }

  it('posts the kind and the trimmed name as JSON and returns the code with its expiry', async () => {
    const calls = stubApi(() => json(201, ISSUED))

    expect(await createPairingCode('console_tablet', '  Tablet terraza  ')).toEqual({
      ok: true,
      code: '482917',
      expiresAt: new Date('2026-11-29T10:10:00.000Z'),
    })
    expect(calls[0].path).toBe('/api/v1/devices/pairing-codes')
    expect(calls[0].init.method).toBe('POST')
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      kind: 'console_tablet',
      name: 'Tablet terraza',
    })
  })

  it('can pair a console, a phone and a TV', () => {
    expect(PAIRING_KINDS).toEqual(['console_tablet', 'staff_phone', 'display_screen'])
  })

  it('asks for a TV code', async () => {
    const calls = stubApi(() => json(201, ISSUED))

    expect(await createPairingCode('display_screen', 'TV salón')).toMatchObject({ ok: true })
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      kind: 'display_screen',
      name: 'TV salón',
    })
  })

  it('sends a name with markup in it as plain data', async () => {
    const calls = stubApi(() => json(201, ISSUED))
    const name = '<img src=x onerror=alert(1)>'

    await createPairingCode('staff_phone', name)

    expect(JSON.parse(calls[0].init.body as string).name).toBe(name)
  })

  it('accepts a name of exactly 80 characters', async () => {
    stubApi(() => json(201, ISSUED))

    expect(await createPairingCode('console_tablet', 'x'.repeat(80))).toMatchObject({ ok: true })
  })

  it.each([
    ['an empty name', ''],
    ['a blank name', '   '],
    ['a name over 80 characters', 'x'.repeat(81)],
  ])('refuses %s before any call is made', async (_label, name) => {
    const calls = stubApi(() => json(201, ISSUED))

    expect(await createPairingCode('console_tablet', name)).toMatchObject({
      ok: false,
      error: { kind: 'invalid' },
    })
    expect(calls).toHaveLength(0)
  })

  it('refuses a kind the page cannot pair before any call is made', async () => {
    const calls = stubApi(() => json(201, ISSUED))

    expect(await createPairingCode('bar_tablet' as PairingKind, 'Barra')).toMatchObject({
      ok: false,
      error: { kind: 'invalid' },
    })
    expect(calls).toHaveLength(0)
  })

  it('answers a refusal of the body as invalid', async () => {
    stubApi(() => json(400, { error: { code: 'validation_error' } }))

    expect(await createPairingCode('console_tablet', 'Barra')).toMatchObject({
      ok: false,
      error: { kind: 'invalid' },
    })
  })

  it.each([
    ['a code that is not six digits', { ...ISSUED, code: '12345' }],
    ['an expiry that is not a date', { ...ISSUED, expires_at: 'mañana' }],
    ['no code at all', { expires_at: ISSUED.expires_at }],
  ])('refuses an answer with %s', async (_label, body) => {
    stubApi(() => json(201, body))

    expect(await createPairingCode('console_tablet', 'Barra')).toMatchObject({
      ok: false,
      error: { kind: 'contract' },
    })
  })

  it.each([
    [403, 'forbidden'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('answers %i as %s', async (status, kind) => {
    stubApi(() => json(status))

    expect(await createPairingCode('console_tablet', 'Barra')).toMatchObject({
      ok: false,
      error: { kind },
    })
  })

  it('answers a call that never reached the API as a network failure', async () => {
    stubApi(() => {
      throw new TypeError('Failed to fetch')
    })

    expect(await createPairingCode('console_tablet', 'Barra')).toMatchObject({
      ok: false,
      error: { kind: 'network' },
    })
  })
})
