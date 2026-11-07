import { afterEach, describe, expect, it } from 'vitest'
import { getToken, isSignedIn, signIn, signOut } from './session'

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl'

afterEach(signOut)

describe('session', () => {
  it('starts signed out', () => {
    expect(isSignedIn()).toBe(false)
  })

  it('is signed in after signIn', () => {
    signIn(JWT)

    expect(isSignedIn()).toBe(true)
  })

  it('holds the token it was given, and none when signed out', () => {
    expect(getToken()).toBeNull()

    signIn(JWT)
    expect(getToken()).toBe(JWT)

    signOut()
    expect(getToken()).toBeNull()
  })

  it('does not count an empty token as a session', () => {
    signIn('')

    expect(isSignedIn()).toBe(false)
  })

  it('is signed out again after signOut', () => {
    signIn(JWT)
    signOut()

    expect(isSignedIn()).toBe(false)
  })

  it('treats a repeated signIn or signOut as harmless', () => {
    signIn(JWT)
    signIn(JWT)
    expect(isSignedIn()).toBe(true)

    signOut()
    signOut()
    expect(isSignedIn()).toBe(false)
  })
})
