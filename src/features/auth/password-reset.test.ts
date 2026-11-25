// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestPasswordReset, resetRefusalMessage } from './password-reset'

const answer = (response: Response | (() => Promise<Response>)) => {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('requestPasswordReset', () => {
  it('posts the email to the public forgot-password endpoint, with the CSRF header', async () => {
    document.cookie = 'bp_csrf=tok; path=/'
    const fetchMock = answer(new Response(null, { status: 202 }))

    expect(await requestPasswordReset(' ana@praza.es ')).toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/password/forgot')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok')
    expect(JSON.parse(init.body as string)).toEqual({ email: 'ana@praza.es' })
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('treats a 200 the same as a 202', async () => {
    answer(new Response(null, { status: 200 }))

    expect(await requestPasswordReset('ana@praza.es')).toEqual({ ok: true })
  })

  it('reports a rate limit', async () => {
    answer(new Response(null, { status: 429 }))

    expect(await requestPasswordReset('ana@praza.es')).toEqual({ ok: false, kind: 'rate-limited' })
  })

  it('reports a server error', async () => {
    answer(new Response(null, { status: 500 }))

    expect(await requestPasswordReset('ana@praza.es')).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a network failure', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(await requestPasswordReset('ana@praza.es')).toEqual({ ok: false, kind: 'network' })
  })

  it('reports another refusal as rejected', async () => {
    answer(new Response(null, { status: 422 }))

    expect(await requestPasswordReset('ana@praza.es')).toEqual({ ok: false, kind: 'rejected' })
  })
})

describe('resetRefusalMessage', () => {
  it('gives each refusal its own fixed message', () => {
    expect(resetRefusalMessage('rate-limited')).toBe('Demasiados intentos. Espera unos minutos.')
    expect(resetRefusalMessage('network')).toBe(
      'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.',
    )
    expect(resetRefusalMessage('server')).toBe(
      'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.',
    )
    expect(resetRefusalMessage('rejected')).toBe(
      'No pudimos enviar el enlace. Revisa el correo e inténtalo de nuevo.',
    )
  })
})
