// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { noteUse, startUse, wasUsedRecently, watchUse } from './last-use'

const KEY = 'bp-last-use'
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const LIMIT = 12 * HOUR
const CLOCK_ROOM = 5 * MINUTE

const START = Date.parse('2026-12-26T08:00:00.000Z')

let stopWatching: () => void = () => {}

const stored = () => localStorage.getItem(KEY)
/** Another tab writes to the storage both tabs share; this tab's module is not told. */
const writtenElsewhere = (time: number | string) => localStorage.setItem(KEY, String(time))
const touch = (type = 'pointerdown') =>
  document.body.dispatchEvent(new Event(type, { bubbles: true }))

/** The computer sleeps: the clock jumps, but no timer of the page runs meanwhile. */
const sleep = (time: number) => vi.setSystemTime(Date.now() + time)

beforeEach(() => {
  vi.useFakeTimers({ now: START })
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  stopWatching()
  stopWatching = () => {}
  vi.restoreAllMocks()
  vi.useRealTimers()
  localStorage.clear()
})

describe('whether the panel was used recently', () => {
  it('is true 11 h 59 min after the last use and false after exactly 12 hours', () => {
    startUse()
    vi.advanceTimersByTime(11 * HOUR + 59 * MINUTE)
    expect(wasUsedRecently()).toBe(true)

    vi.advanceTimersByTime(MINUTE - 1)
    expect(wasUsedRecently()).toBe(true)
    vi.advanceTimersByTime(1)
    expect(wasUsedRecently()).toBe(false)
  })

  it.each([
    ['is missing', null],
    ['is empty', ''],
    ['is text', 'yesterday'],
    ['is not a finite number', 'Infinity'],
    ['is an object', `{"at":${START}}`],
    ['lies more than 5 minutes in the future', String(START + MINUTE + CLOCK_ROOM + 1)],
  ])('is false when the stored time %s, and a touch does not repair it', (_, value) => {
    startUse()
    expect(wasUsedRecently()).toBe(true)

    // Past the 30 seconds without a second write, so only the unusable time can stop the touch.
    vi.advanceTimersByTime(MINUTE)
    if (value === null) localStorage.removeItem(KEY)
    else writtenElsewhere(value)
    expect(wasUsedRecently()).toBe(false)
    noteUse()
    expect(stored()).toBe(value)
    expect(wasUsedRecently()).toBe(false)
  })

  it('is true for a time up to 5 minutes in the future, as after a small clock correction', () => {
    writtenElsewhere(START + CLOCK_ROOM)
    expect(wasUsedRecently()).toBe(true)
    writtenElsewhere(START + CLOCK_ROOM + 1)
    expect(wasUsedRecently()).toBe(false)
  })

  it('is false with nothing stored, also when the clock stands in the first hours of 1970', () => {
    vi.setSystemTime(HOUR)
    expect(wasUsedRecently()).toBe(false)
    noteUse()
    expect(stored()).toBeNull()

    startUse()
    expect(wasUsedRecently()).toBe(true)
  })

  it('is false when the storage throws, and nothing breaks the page', () => {
    startUse()
    expect(wasUsedRecently()).toBe(true)

    const refuse = () => {
      throw new DOMException('The storage is blocked', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    expect(wasUsedRecently()).toBe(false)
    expect(startUse).not.toThrow()
    expect(noteUse).not.toThrow()
  })

  it('counts the use in another tab, whatever this tab remembers itself', () => {
    startUse()
    vi.advanceTimersByTime(11 * HOUR)
    writtenElsewhere(Date.now())
    vi.advanceTimersByTime(2 * HOUR)
    expect(wasUsedRecently()).toBe(true)

    vi.advanceTimersByTime(10 * HOUR)
    expect(wasUsedRecently()).toBe(false)
  })
})

describe('what sets the time of the last use', () => {
  it('is a touch up to 11 h 59 min later, and from 12 hours on only a sign-in', () => {
    startUse()
    vi.advanceTimersByTime(11 * HOUR + 59 * MINUTE)
    noteUse()
    const touched = Date.now()
    expect(stored()).toBe(String(touched))

    vi.advanceTimersByTime(LIMIT)
    noteUse()
    expect(stored()).toBe(String(touched))
    expect(wasUsedRecently()).toBe(false)

    startUse()
    expect(stored()).toBe(String(touched + LIMIT))
    expect(wasUsedRecently()).toBe(true)
  })

  it('stores one number, the time, and nothing else in the browser', () => {
    startUse()
    expect(Object.entries(localStorage)).toEqual([[KEY, String(START)]])

    stopWatching = watchUse()
    vi.advanceTimersByTime(HOUR)
    touch()
    expect(Object.entries(localStorage)).toEqual([[KEY, String(START + HOUR)]])
    expect(sessionStorage).toHaveLength(0)
  })
})

describe('the watch over the page', () => {
  it.each(['pointerdown', 'keydown', 'touchstart'])('counts a %s, until it is stopped', (type) => {
    startUse()
    stopWatching = watchUse()
    vi.advanceTimersByTime(HOUR)
    touch(type)
    expect(stored()).toBe(String(START + HOUR))

    stopWatching()
    vi.advanceTimersByTime(HOUR)
    touch(type)
    expect(stored()).toBe(String(START + HOUR))
  })

  it('counts the press of a key, but not the key that stays down', () => {
    const key = (repeat: boolean) =>
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', repeat, bubbles: true }))
    startUse()
    stopWatching = watchUse()
    vi.advanceTimersByTime(HOUR)
    key(false)
    const pressed = String(START + HOUR)
    expect(stored()).toBe(pressed)

    for (let minute = 0; minute < 13 * 60; minute += 1) {
      vi.advanceTimersByTime(MINUTE)
      key(true)
    }
    expect(stored()).toBe(pressed)
    expect(wasUsedRecently()).toBe(false)
  })

  it('writes at most once in 30 seconds, however often the page is touched', () => {
    startUse()
    stopWatching = watchUse()
    vi.advanceTimersByTime(HOUR)
    const write = vi.spyOn(Storage.prototype, 'setItem')
    for (let second = 0; second < 30; second += 1) {
      touch(second % 2 === 0 ? 'pointerdown' : 'keydown')
      vi.advanceTimersByTime(SECOND)
    }
    expect(write).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(SECOND)
    touch()
    expect(write.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(wasUsedRecently()).toBe(true)
  })

  it('judges the first touch after waking the computer against the time before the sleep', () => {
    startUse()
    stopWatching = watchUse()
    vi.advanceTimersByTime(HOUR)
    touch()
    // A second touch within the 30 seconds must not be written later, after the sleep.
    vi.advanceTimersByTime(10 * SECOND)
    touch()
    const before = stored()
    expect(before).toBe(String(START + HOUR))

    sleep(13 * HOUR)
    touch()
    vi.advanceTimersByTime(MINUTE)
    touch('keydown')
    expect(stored()).toBe(before)
    expect(wasUsedRecently()).toBe(false)
  })
})
