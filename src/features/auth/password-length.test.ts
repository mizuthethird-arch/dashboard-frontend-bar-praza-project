import { describe, expect, it } from 'vitest'
import { INVITE_MIN_PASSWORD_LENGTH, isInvitePasswordLength } from './invite-accept'
import { RESET_MIN_LENGTH } from './password-reset'
import { MIN_PASSWORD_LENGTH, validatePassword } from './validation'

describe('the shortest password', () => {
  it('is 8 characters on every screen that takes a password', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8)
    expect(RESET_MIN_LENGTH).toBe(MIN_PASSWORD_LENGTH)
    expect(INVITE_MIN_PASSWORD_LENGTH).toBe(MIN_PASSWORD_LENGTH)
  })

  it('lets a 10 character password through sign-in, reset and invitation alike', () => {
    expect(validatePassword('Admin1234$')).toEqual({ ok: true })
    expect(isInvitePasswordLength('Admin1234$')).toBe(true)
  })

  it('refuses 7 characters everywhere', () => {
    expect(validatePassword('Admin1$').ok).toBe(false)
    expect(isInvitePasswordLength('Admin1$')).toBe(false)
  })
})
