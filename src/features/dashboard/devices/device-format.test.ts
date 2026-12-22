import { describe, expect, it } from 'vitest'
import { countdownText, groupCode, kindLabel, lastSignalText, secondsUntil } from './device-format'

const NOW = new Date('2026-11-29T10:00:00.000Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)

describe('kindLabel', () => {
  it('names the three kinds this page can pair', () => {
    expect(kindLabel('console_tablet')).toBe('Consola')
    expect(kindLabel('staff_phone')).toBe('Tomar pedido')
    expect(kindLabel('display_screen')).toBe('Pantalla TV')
  })

  it('names any other kind Otro, never with its raw value', () => {
    expect(kindLabel('bar_tablet')).toBe('Otro')
  })

  it('does not read inherited keys as kinds', () => {
    expect(kindLabel('toString')).toBe('Otro')
  })
})

describe('lastSignalText', () => {
  it.each([
    ['never seen', null, 'nunca'],
    ['seen half a minute ago', minutesAgo(0.5), 'ahora'],
    ['seen in the future, from clock skew', new Date(NOW.getTime() + 300_000), 'ahora'],
    ['seen 5 minutes ago', minutesAgo(5), 'hace 5 min'],
    ['seen 3 hours ago', minutesAgo(180), 'hace 3 h'],
    ['seen 50 hours ago', minutesAgo(3000), 'hace 50 h'],
  ])('shows a device %s as "%s"', (_label, lastSeenAt, text) => {
    expect(lastSignalText(lastSeenAt, NOW)).toBe(text)
  })
})

describe('groupCode', () => {
  it('groups the six digits in two blocks of three', () => {
    expect(groupCode('482917')).toBe('482 917')
  })
})

describe('countdownText', () => {
  it.each([
    [581, '9:41'],
    [600, '10:00'],
    [5, '0:05'],
    [0, '0:00'],
  ])('shows %i seconds as %s', (seconds, text) => {
    expect(countdownText(seconds)).toBe(text)
  })
})

describe('secondsUntil', () => {
  it('rounds a part second up, so the last second still shows', () => {
    expect(secondsUntil(new Date(NOW.getTime() + 1500), NOW.getTime())).toBe(2)
  })

  it('never goes below zero once the time has passed', () => {
    expect(secondsUntil(new Date(NOW.getTime() - 1000), NOW.getTime())).toBe(0)
  })

  it('counts the whole ten minutes of a fresh code', () => {
    expect(secondsUntil(new Date(NOW.getTime() + 600_000), NOW.getTime())).toBe(600)
  })
})
