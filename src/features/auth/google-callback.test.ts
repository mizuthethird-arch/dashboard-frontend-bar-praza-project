// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  finishGoogleSignIn,
  takeAttempt,
  takeCallbackParams,
  type CallbackParams,
} from './google-callback'
import { GOOGLE_ATTEMPT_KEY } from './google-sign-in'

const CALLBACK = '/auth/google/callback'
const ATTEMPT = { state: 'state-1', nonce: 'nonce-1', verifier: 'v'.repeat(43) }
const PARAMS: CallbackParams = { code: 'code-1', state: 'state-1', providerError: null }

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const profile = {
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role: 'owner' },
}

function answer(response: () => Response | Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(async () => response())
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  window.history.replaceState(null, '', CALLBACK)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('takeCallbackParams', () => {
  it('reads the code and the state from the query', () => {
    window.history.replaceState(null, '', `${CALLBACK}?code=code-1&state=state-1`)

    expect(takeCallbackParams()).toEqual({ code: 'code-1', state: 'state-1', providerError: null })
  })

  it('removes the query from the address and keeps the path', () => {
    window.history.replaceState(null, '', `${CALLBACK}?code=code-1&state=state-1`)

    takeCallbackParams()

    expect(window.location.pathname).toBe(CALLBACK)
    expect(window.location.search).toBe('')
  })

  it('reports the provider error value without reading its description', () => {
    window.history.replaceState(
      null,
      '',
      `${CALLBACK}?error=access_denied&error_description=secret`,
    )

    expect(takeCallbackParams()).toEqual({
      code: null,
      state: null,
      providerError: 'access_denied',
    })
    expect(window.location.search).toBe('')
  })

  it('reports nothing when the query has no code or state', () => {
    expect(takeCallbackParams()).toEqual({ code: null, state: null, providerError: null })
  })
})

describe('takeAttempt', () => {
  it('returns the stored attempt and removes it', () => {
    sessionStorage.setItem(GOOGLE_ATTEMPT_KEY, JSON.stringify(ATTEMPT))

    expect(takeAttempt()).toEqual(ATTEMPT)
    expect(sessionStorage.getItem(GOOGLE_ATTEMPT_KEY)).toBeNull()
  })

  it('returns null when no attempt is stored', () => {
    expect(takeAttempt()).toBeNull()
  })

  it('returns null and removes the entry when it is not valid JSON', () => {
    sessionStorage.setItem(GOOGLE_ATTEMPT_KEY, '{not json')

    expect(takeAttempt()).toBeNull()
    expect(sessionStorage.getItem(GOOGLE_ATTEMPT_KEY)).toBeNull()
  })

  it('returns null when a field is missing or not text', () => {
    sessionStorage.setItem(GOOGLE_ATTEMPT_KEY, JSON.stringify({ ...ATTEMPT, nonce: 7 }))

    expect(takeAttempt()).toBeNull()
  })

  it('returns null when the stored value is not an object', () => {
    sessionStorage.setItem(GOOGLE_ATTEMPT_KEY, JSON.stringify(['state-1']))

    expect(takeAttempt()).toBeNull()
  })
})

describe('finishGoogleSignIn', () => {
  it('exchanges the code for the session and posts the panel surface with the verifier and nonce', async () => {
    const fetchMock = answer(() => json(200, profile))

    const outcome = await finishGoogleSignIn(PARAMS, ATTEMPT)

    expect(outcome).toEqual({
      ok: true,
      session: {
        user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
        staff: { id: 's1', venueId: 'v1', role: 'owner' },
      },
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toMatch(/\/api\/v1\/auth\/google$/)
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({
      code: 'code-1',
      code_verifier: ATTEMPT.verifier,
      nonce: ATTEMPT.nonce,
      surface: 'panel',
    })
  })

  it('answers cancelled, without calling the API, when the visitor cancels at Google', async () => {
    const fetchMock = answer(() => json(200, profile))

    expect(
      await finishGoogleSignIn({ ...PARAMS, providerError: 'access_denied' }, ATTEMPT),
    ).toEqual({ ok: false, kind: 'cancelled' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['another provider error', { ...PARAMS, providerError: 'server_error' }, ATTEMPT],
    ['a missing code', { ...PARAMS, code: null }, ATTEMPT],
    ['a missing state', { ...PARAMS, state: null }, ATTEMPT],
    ['no stored attempt', PARAMS, null],
    ['a state that does not match', { ...PARAMS, state: 'state-2' }, ATTEMPT],
    ['a state of another length', { ...PARAMS, state: 'state-1-longer' }, ATTEMPT],
  ])('fails without calling the API on %s', async (_label, params, attempt) => {
    const fetchMock = answer(() => json(200, profile))

    expect(await finishGoogleSignIn(params, attempt)).toEqual({ ok: false, kind: 'failed' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    [403, 'no-access'],
    [401, 'failed'],
    [400, 'failed'],
    [429, 'rate-limited'],
    [404, 'unavailable'],
    [502, 'unavailable'],
    [500, 'unavailable'],
  ])('answers %i as %s', async (status, kind) => {
    answer(() => json(status, { error: { code: 'x', message: 'server text must not be shown' } }))

    expect(await finishGoogleSignIn(PARAMS, ATTEMPT)).toEqual({ ok: false, kind })
  })

  it('answers unavailable when the API cannot be reached', async () => {
    answer(() => {
      throw new TypeError('fetch failed')
    })

    expect(await finishGoogleSignIn(PARAMS, ATTEMPT)).toEqual({ ok: false, kind: 'unavailable' })
  })

  it('answers unavailable when a 200 is not JSON', async () => {
    answer(() => new Response('<html>', { status: 200 }))

    expect(await finishGoogleSignIn(PARAMS, ATTEMPT)).toEqual({ ok: false, kind: 'unavailable' })
  })

  it('answers unavailable when a 200 does not carry a session', async () => {
    answer(() => json(200, { user: { id: 'u1' } }))

    expect(await finishGoogleSignIn(PARAMS, ATTEMPT)).toEqual({ ok: false, kind: 'unavailable' })
  })
})
