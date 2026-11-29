// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GOOGLE_ATTEMPT_KEY, goToGoogle, startGoogleSignIn } from './google-sign-in'
import { s256Challenge } from './google-pkce'
import type { GoogleConfig } from './google-config'

const config: GoogleConfig = {
  authorizeUrl: 'https://idp.example.test/oauth2/authorize',
  clientId: 'client-1',
}
const ORIGIN = 'https://panel.example.test'

function storedAttempt() {
  return JSON.parse(sessionStorage.getItem(GOOGLE_ATTEMPT_KEY) ?? 'null') as {
    state: string
    nonce: string
    verifier: string
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  localStorage.clear()
})

describe('startGoogleSignIn', () => {
  it('builds the authorization request for the panel with PKCE, state and nonce', async () => {
    const url = new URL((await startGoogleSignIn(config, ORIGIN)) as string)
    const attempt = storedAttempt()

    expect(url.origin + url.pathname).toBe(config.authorizeUrl)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'client-1',
      redirect_uri: `${ORIGIN}/auth/google/callback`,
      scope: 'openid email profile',
      state: attempt.state,
      nonce: attempt.nonce,
      code_challenge: await s256Challenge(attempt.verifier),
      code_challenge_method: 'S256',
    })
  })

  it('keeps the query the authorization endpoint already has', async () => {
    const url = new URL(
      (await startGoogleSignIn(
        { ...config, authorizeUrl: `${config.authorizeUrl}?prompt=select_account` },
        ORIGIN,
      )) as string,
    )

    expect(url.searchParams.get('prompt')).toBe('select_account')
    expect(url.searchParams.get('client_id')).toBe('client-1')
  })

  it('keeps state, nonce and a verifier of at least 43 characters under one session key', async () => {
    await startGoogleSignIn(config, ORIGIN)
    const attempt = storedAttempt()

    expect(sessionStorage.length).toBe(1)
    expect(attempt.state).not.toBe('')
    expect(attempt.nonce).not.toBe('')
    expect(attempt.verifier.length).toBeGreaterThanOrEqual(43)
    expect(localStorage.length).toBe(0)
  })

  it('returns null and keeps nothing when the browser refuses session storage', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })

    expect(await startGoogleSignIn(config, ORIGIN)).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })

  it('returns null and keeps nothing when the page cannot compute the challenge', async () => {
    vi.stubGlobal('crypto', {
      getRandomValues: crypto.getRandomValues.bind(crypto),
      subtle: undefined,
    })

    expect(await startGoogleSignIn(config, ORIGIN)).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })
})

describe('goToGoogle', () => {
  it('hands the authorization URL to the navigation and reports success', async () => {
    const go = vi.fn()

    expect(await goToGoogle(config, ORIGIN, go)).toBe(true)
    expect(go).toHaveBeenCalledTimes(1)
    expect(String(go.mock.calls[0][0])).toContain(config.authorizeUrl)
  })

  it('does not navigate and reports failure when the sign-in cannot start', async () => {
    vi.stubGlobal('crypto', {
      getRandomValues: crypto.getRandomValues.bind(crypto),
      subtle: undefined,
    })
    const go = vi.fn()

    expect(await goToGoogle(config, ORIGIN, go)).toBe(false)
    expect(go).not.toHaveBeenCalled()
  })
})
