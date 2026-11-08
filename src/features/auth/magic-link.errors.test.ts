// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  codeRefusalMessage,
  requestMagicLink,
  requestRefusalMessage,
  verifyMagicCode,
  verifyMagicLink,
} from './magic-link'
import { readSession } from './session'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the fixed messages', () => {
  it('a refused request says what went wrong, never the server text', () => {
    expect(requestRefusalMessage('rate-limited')).toBe('Demasiados intentos. Espera unos minutos.')
    expect(requestRefusalMessage('network')).toBe(
      'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.',
    )
    expect(requestRefusalMessage('server')).toBe(
      'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.',
    )
    expect(requestRefusalMessage('rejected')).toBe(
      'No pudimos enviar el enlace. Revisa el correo e inténtalo de nuevo.',
    )
  })

  it('a refused code says what went wrong', () => {
    expect(codeRefusalMessage('rate-limited')).toBe('Demasiados intentos. Espera unos minutos.')
    expect(codeRefusalMessage('no-access')).toBe('Esta cuenta no tiene acceso al panel')
    expect(codeRefusalMessage('server')).toBe(
      'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.',
    )
  })
})

describe('a call that never reached the API', () => {
  it('a timeout counts as a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('timed out', 'TimeoutError')
      }),
    )

    expect(await verifyMagicLink('abc123')).toEqual({ ok: false, kind: 'network' })
    expect(await requestMagicLink('ana@praza.es', false)).toEqual({ ok: false, kind: 'network' })
    expect(await verifyMagicCode('ana@praza.es', '123456')).toEqual({ ok: false, kind: 'network' })
  })
})

describe('an answer that is not the expected JSON', () => {
  it('a 200 with a body that is not JSON is a server error for the link and the code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 200 })),
    )

    expect(await verifyMagicLink('abc123')).toEqual({ ok: false, kind: 'server' })
    expect(await verifyMagicCode('ana@praza.es', '123456')).toEqual({ ok: false, kind: 'server' })
  })

  it('a 400 whose body is not JSON counts zero attempts left', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 400 })),
    )

    expect(await verifyMagicCode('ana@praza.es', '000000')).toEqual({
      ok: false,
      kind: 'invalid-code',
      attemptsLeft: 0,
    })
  })

  it('/me with a body that is not JSON is no session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 200 })),
    )

    expect(await readSession()).toBeNull()
  })

  it('/me answering 200 without a profile is no session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    )

    expect(await readSession()).toBeNull()
  })

  it('/me answering 401 is no session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 401 })),
    )

    expect(await readSession()).toBeNull()
  })
})
