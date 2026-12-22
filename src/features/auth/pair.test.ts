// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { codeFromHash, isPairCode, pairDevice, pairingLinkFor } from './pair'

type Call = { path: string; init: RequestInit }

// Answers the pairing call with the response the test gives, and records the calls.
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

const json = (status: number, body?: unknown, headers?: Record<string, string>) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers })

const PAIRED = { device: { id: 'd-1', name: 'Tablet terraza', kind: 'console_tablet' } }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isPairCode', () => {
  it.each(['482917', '000000'])('accepts the six digits %s', (code) => {
    expect(isPairCode(code)).toBe(true)
  })

  it.each(['', '48291', '4829170', '48 917', '48291a', '48291\n', '-82917', '٤٨٢٩١٧'])(
    'rejects %j, which is not exactly six ASCII digits',
    (code) => {
      expect(isPairCode(code)).toBe(false)
    },
  )
})

describe('pairDevice', () => {
  it('posts the code in the body to the pairing endpoint with the CSRF header and cookies', async () => {
    const calls = stubApi(() => json(201, PAIRED))

    await pairDevice('482917')

    expect(calls).toHaveLength(1)
    expect(calls[0].path).toBe('/api/v1/devices/pair')
    expect(calls[0].init.method).toBe('POST')
    expect(calls[0].init.credentials).toBe('include')
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ code: '482917' })
    expect((calls[0].init.headers as Record<string, string>)['X-CSRF-Token']).toBe('test-csrf')
  })

  it('never puts the code in the address', async () => {
    const calls = stubApi(() => json(201, PAIRED))

    await pairDevice('482917')

    expect(calls[0].path).not.toContain('482917')
  })

  it('does not call the API for a code that is not six digits', async () => {
    const calls = stubApi(() => json(201, PAIRED))

    expect(await pairDevice('48291')).toEqual({ ok: false, kind: 'invalid' })
    expect(calls).toHaveLength(0)
  })

  it('gives the name of the paired device', async () => {
    stubApi(() => json(201, PAIRED))

    expect(await pairDevice('482917')).toEqual({ ok: true, deviceName: 'Tablet terraza' })
  })

  it('says when the paired device is a TV', async () => {
    stubApi(() => json(201, { device: { id: 'd-1', name: 'TV salón', kind: 'display_screen' } }))

    expect(await pairDevice('482917')).toEqual({
      ok: true,
      deviceName: 'TV salón',
      isDisplay: true,
    })
  })

  it.each(['console_tablet', 'staff_phone', undefined, 7])(
    'does not call a device of kind %s a TV',
    async (kind) => {
      stubApi(() => json(201, { device: { id: 'd-1', name: 'Barra', kind } }))

      expect(await pairDevice('482917')).not.toHaveProperty('isDisplay')
    },
  )

  it('names a device nobody has named with a fixed label', async () => {
    stubApi(() => json(201, { device: { id: 'd-1', name: null, kind: 'console_tablet' } }))

    expect(await pairDevice('482917')).toEqual({ ok: true, deviceName: 'Esta tablet' })
  })

  it('takes the fixed label when the name is longer than 120 characters', async () => {
    stubApi(() =>
      json(201, { device: { id: 'd-1', name: 'x'.repeat(121), kind: 'console_tablet' } }),
    )

    expect(await pairDevice('482917')).toEqual({ ok: true, deviceName: 'Esta tablet' })
  })

  it('treats a 201 without a device object as a server failure', async () => {
    stubApi(() => json(201, { token: 'not-expected' }))

    expect(await pairDevice('482917')).toEqual({ ok: false, kind: 'server' })
  })

  it('treats a 201 whose body is not JSON as a server failure', async () => {
    stubApi(() => new Response('<html>', { status: 201 }))

    expect(await pairDevice('482917')).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a 400 as an invalid code', async () => {
    stubApi(() => json(400, { error: { code: 'invalid_code' } }))

    expect(await pairDevice('000000')).toEqual({ ok: false, kind: 'invalid' })
  })

  it('reports a 410 as an expired or used code', async () => {
    stubApi(() => json(410, { error: { code: 'code_expired' } }))

    expect(await pairDevice('482917')).toEqual({ ok: false, kind: 'expired' })
  })

  it('reports a 429 with the seconds the Retry-After header asks for', async () => {
    stubApi(() => json(429, { error: { code: 'rate_limited' } }, { 'Retry-After': '30' }))

    expect(await pairDevice('482917')).toEqual({
      ok: false,
      kind: 'rate-limited',
      retryAfterSeconds: 30,
    })
  })

  it('waits a minute after a 429 that has no Retry-After header', async () => {
    stubApi(() => json(429))

    expect(await pairDevice('482917')).toEqual({
      ok: false,
      kind: 'rate-limited',
      retryAfterSeconds: 60,
    })
  })

  it('reports any other status as a server failure', async () => {
    stubApi(() => json(500, { error: { code: 'internal' } }))

    expect(await pairDevice('482917')).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a lost connection as a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    expect(await pairDevice('482917')).toEqual({ ok: false, kind: 'network' })
  })

  it('reports a timed-out call as a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('The operation timed out.', 'TimeoutError')
      }),
    )

    expect(await pairDevice('482917')).toEqual({ ok: false, kind: 'network' })
  })

  it('never carries the server text of a refusal into its outcome', async () => {
    stubApi(() => json(400, { error: { code: 'invalid_code', message: 'TEXTO-DEL-SERVIDOR' } }))

    const outcome = await pairDevice('000000')

    expect(JSON.stringify(outcome)).not.toContain('TEXTO-DEL-SERVIDOR')
  })
})

describe('the pairing link', () => {
  it('puts the code in the fragment of the pair address, never in the query', () => {
    expect(pairingLinkFor('https://bp.example', '/', '482917')).toBe(
      'https://bp.example/pair#code=482917',
    )
    expect(pairingLinkFor('https://bp.example', '/panel/', '482917')).toBe(
      'https://bp.example/panel/pair#code=482917',
    )
  })

  it('reads the code back from the fragment', () => {
    expect(codeFromHash('#code=482917')).toBe('482917')
  })

  it.each([
    '',
    '#',
    '#code=',
    '#code=12345',
    '#code=1234567',
    '#code=12a456',
    '#x=482917',
    '#code=482917&a=1',
  ])('reads no code from %j', (hash) => {
    expect(codeFromHash(hash)).toBeNull()
  })
})
