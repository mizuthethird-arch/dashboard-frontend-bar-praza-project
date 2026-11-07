import { afterEach, describe, expect, it } from 'vitest'
import { getSession, isSignedIn, signIn, signOut } from './session'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}

afterEach(signOut)

describe('session', () => {
  it('starts signed out', () => {
    expect(isSignedIn()).toBe(false)
  })

  it('is signed in after signIn', () => {
    signIn(SESSION)

    expect(isSignedIn()).toBe(true)
  })

  it('holds the profile it was given, and none when signed out', () => {
    expect(getSession()).toBeNull()

    signIn(SESSION)
    expect(getSession()).toEqual(SESSION)

    signOut()
    expect(getSession()).toBeNull()
  })

  it('is signed out again after signOut', () => {
    signIn(SESSION)
    signOut()

    expect(isSignedIn()).toBe(false)
  })

  it('treats a repeated signIn or signOut as harmless', () => {
    signIn(SESSION)
    signIn(SESSION)
    expect(isSignedIn()).toBe(true)

    signOut()
    signOut()
    expect(isSignedIn()).toBe(false)
  })
})
