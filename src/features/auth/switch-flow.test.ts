import { describe, expect, it } from 'vitest'
import {
  attemptsText,
  initialOf,
  lockCountdown,
  switchLanding,
  UNAVAILABLE_SWITCH_MESSAGE,
} from './switch-flow'

describe('switchLanding', () => {
  it('goes home on a successful switch', () => {
    expect(switchLanding({ ok: true })).toEqual({ to: 'home' })
  })

  it('keeps the PIN screen with the attempts left after a wrong PIN', () => {
    expect(switchLanding({ ok: false, kind: 'wrong', attemptsLeft: 2 })).toEqual({
      to: 'wrong',
      attemptsLeft: 2,
    })
  })

  it('shows the lock with its end time', () => {
    const until = new Date('2026-11-29T21:17:00.000Z')
    expect(switchLanding({ ok: false, kind: 'locked', lockedUntil: until })).toEqual({
      to: 'locked',
      until,
    })
  })

  it('counts a rate limit down in seconds', () => {
    expect(switchLanding({ ok: false, kind: 'rate-limited', retryAfterSeconds: 30 })).toEqual({
      to: 'cooling',
      seconds: 30,
    })
  })

  it('sends the visitor to sign in again when the session has ended', () => {
    expect(switchLanding({ ok: false, kind: 'session-ended' })).toEqual({ to: 'session-ended' })
  })

  it('shows a fixed message when the switch failed', () => {
    expect(switchLanding({ ok: false, kind: 'failed' })).toEqual({
      to: 'failed',
      message: UNAVAILABLE_SWITCH_MESSAGE,
    })
  })
})

describe('attemptsText', () => {
  it('counts the attempts in plural', () => {
    expect(attemptsText(2)).toBe('PIN incorrecto. Te quedan 2 intentos.')
  })

  it('counts the last attempt in singular', () => {
    expect(attemptsText(1)).toBe('PIN incorrecto. Te queda 1 intento.')
  })

  it('says only that the PIN is wrong when the count is unknown', () => {
    expect(attemptsText(null)).toBe('PIN incorrecto.')
  })
})

describe('lockCountdown', () => {
  const now = new Date('2026-11-29T21:00:00.000Z')

  it('reads the time left as minutes and seconds', () => {
    expect(lockCountdown(new Date('2026-11-29T21:04:52.000Z'), now)).toBe('4:52')
  })

  it('pads the seconds to two digits', () => {
    expect(lockCountdown(new Date('2026-11-29T21:00:09.000Z'), now)).toBe('0:09')
  })

  it('keeps counting minutes past an hour', () => {
    expect(lockCountdown(new Date('2026-11-29T22:00:05.000Z'), now)).toBe('60:05')
  })

  it('reads zero once the lock has passed', () => {
    expect(lockCountdown(new Date('2026-11-29T20:59:00.000Z'), now)).toBe('0:00')
  })
})

describe('initialOf', () => {
  it('uses the first letter of the name, in capitals', () => {
    expect(initialOf('iria')).toBe('I')
  })

  it('ignores the spaces before the name', () => {
    expect(initialOf('   Xoán')).toBe('X')
  })

  it('keeps the accented capital of a name that starts with ñ', () => {
    expect(initialOf('ñandú')).toBe('Ñ')
  })

  it('falls back to a question mark when the name is blank', () => {
    expect(initialOf('   ')).toBe('?')
    expect(initialOf('')).toBe('?')
  })
})
