import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { daysOf, hoursText, mondayOf, plannedHours, shiftTimes, thisWeek, weekLater } from './week'

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-23T11:00:00Z') }))
afterEach(() => vi.useRealTimers())

describe('the week of the rota', () => {
  it('starts on Monday, for a Sunday too', () => {
    expect(thisWeek()).toBe('2026-12-21')
    expect(mondayOf('2026-12-27')).toBe('2026-12-21')
    expect(mondayOf('2026-12-21')).toBe('2026-12-21')
    expect(daysOf('2026-12-28').at(-1)).toBe('2027-01-03')
  })

  it('ends a shift past midnight on the next day', () => {
    expect(shiftTimes('2026-12-23', '19:00', '00:30')).toEqual({
      starts_at: '2026-12-23T18:00:00.000Z',
      ends_at: '2026-12-23T23:30:00.000Z',
    })
    expect(shiftTimes('2026-12-23', '10:00', '16:00').ends_at).toBe('2026-12-23T15:00:00.000Z')
  })

  it('copies a week at the same time on the clock, across the change to summer time', () => {
    const [copy] = weekLater([
      { staff_id: 'a', role: 'Cocina', ...shiftTimes('2027-03-26', '10:00', '16:00') },
    ])
    expect(copy).toEqual({
      staff_id: 'a',
      role: 'Cocina',
      starts_at: '2027-04-02T08:00:00.000Z',
      ends_at: '2027-04-02T14:00:00.000Z',
    })
  })

  it('adds up the hours of each person, with zero for someone without shifts', () => {
    const shift = { role: 'Cocina', ...shiftTimes('2026-12-23', '10:00', '16:30') }
    const people = [
      { id: 'c', name: 'Carmela' },
      { id: 'b', name: 'Brais' },
      { id: 'a', name: 'Antía' },
    ]
    const hours = plannedHours(
      [
        { ...shift, staff_id: 'a' },
        { ...shift, staff_id: null },
      ],
      people,
    )
    expect(hours.map(({ name, hours: total }) => [name, hoursText(total)])).toEqual([
      ['Antía', '6,5 h'],
      ['Brais', '0 h'],
      ['Carmela', '0 h'],
    ])
  })
})
