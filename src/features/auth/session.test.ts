import { afterEach, describe, expect, it } from 'vitest'
import { isSignedIn, signIn, signOut } from './session'

afterEach(signOut)

describe('session', () => {
  it('starts signed out', () => {
    expect(isSignedIn()).toBe(false)
  })

  it('is signed in after signIn', () => {
    signIn()

    expect(isSignedIn()).toBe(true)
  })

  it('is signed out again after signOut', () => {
    signIn()
    signOut()

    expect(isSignedIn()).toBe(false)
  })

  it('treats a repeated signIn or signOut as harmless', () => {
    signIn()
    signIn()
    expect(isSignedIn()).toBe(true)

    signOut()
    signOut()
    expect(isSignedIn()).toBe(false)
  })
})
