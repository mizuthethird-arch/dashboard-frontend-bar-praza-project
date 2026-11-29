import { afterEach, describe, expect, it, vi } from 'vitest'
import { googleConfig, googleSettings } from './google-config'

const AUTHORIZE = 'https://idp.example.test/oauth2/authorize'

describe('googleSettings', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('reads the authorize URL and the client id from this build by name', () => {
    vi.stubEnv('VITE_GOOGLE_AUTHORIZE_URL', AUTHORIZE)
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-1')

    expect(googleSettings()).toEqual({ authorizeUrl: AUTHORIZE, clientId: 'client-1' })
  })
})

describe('googleConfig', () => {
  it('is off when neither variable is set', () => {
    expect(googleConfig({})).toBeNull()
  })

  it('is off when only the authorize URL is set', () => {
    expect(googleConfig({ VITE_GOOGLE_AUTHORIZE_URL: AUTHORIZE })).toBeNull()
  })

  it('is off when only the client id is set', () => {
    expect(googleConfig({ VITE_GOOGLE_CLIENT_ID: 'client-1' })).toBeNull()
  })

  it('is off when either variable is empty', () => {
    expect(
      googleConfig({ VITE_GOOGLE_AUTHORIZE_URL: '', VITE_GOOGLE_CLIENT_ID: 'client-1' }),
    ).toBeNull()
    expect(
      googleConfig({ VITE_GOOGLE_AUTHORIZE_URL: AUTHORIZE, VITE_GOOGLE_CLIENT_ID: '' }),
    ).toBeNull()
  })

  it('reads the authorize URL and the client id when both are set over https', () => {
    expect(
      googleConfig({ VITE_GOOGLE_AUTHORIZE_URL: AUTHORIZE, VITE_GOOGLE_CLIENT_ID: 'client-1' }),
    ).toEqual({ authorizeUrl: AUTHORIZE, clientId: 'client-1' })
  })

  it.each([
    'http://localhost:9000/default/authorize',
    'http://127.0.0.1:8081/default/authorize',
    'http://[::1]:8081/default/authorize',
  ])('accepts the loopback address %s over http', (authorizeUrl) => {
    expect(
      googleConfig({ VITE_GOOGLE_AUTHORIZE_URL: authorizeUrl, VITE_GOOGLE_CLIENT_ID: 'client-1' }),
    ).not.toBeNull()
  })

  it.each([
    'http://idp.example.test/oauth2/authorize',
    'http://localhost.example.test/authorize',
    'http://127.0.0.1.example.test/authorize',
    'ftp://idp.example.test/authorize',
    'javascript:alert(1)',
    'not a url',
  ])('refuses the authorize URL %s', (authorizeUrl) => {
    expect(
      googleConfig({ VITE_GOOGLE_AUTHORIZE_URL: authorizeUrl, VITE_GOOGLE_CLIENT_ID: 'client-1' }),
    ).toBeNull()
  })
})
