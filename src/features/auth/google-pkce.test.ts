import { describe, expect, it } from 'vitest'
import { randomBase64Url, s256Challenge } from './google-pkce'

const BASE64URL = /^[A-Za-z0-9_-]+$/

describe('randomBase64Url', () => {
  it('returns at least 43 characters of the base64url alphabet, without padding', () => {
    const value = randomBase64Url()

    expect(value.length).toBeGreaterThanOrEqual(43)
    expect(value).toMatch(BASE64URL)
  })

  it('returns a different value each time', () => {
    expect(randomBase64Url()).not.toBe(randomBase64Url())
  })
})

describe('s256Challenge', () => {
  it('matches the S256 example of RFC 7636, appendix B', async () => {
    const challenge = await s256Challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')

    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('returns base64url without padding', async () => {
    const challenge = await s256Challenge(randomBase64Url())

    expect(challenge).toMatch(BASE64URL)
    expect(challenge).toHaveLength(43)
  })
})
