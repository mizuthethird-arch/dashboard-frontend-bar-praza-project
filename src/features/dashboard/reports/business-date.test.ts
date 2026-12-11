import { describe, expect, it } from 'vitest'
import { lastDays, lastWeek, madridBusinessDate, shortDay, thisMonth } from './business-date'

describe('madridBusinessDate', () => {
  it('is the Madrid date of an instant', () => {
    expect(madridBusinessDate(new Date('2026-12-09T12:00:00Z'))).toBe('2026-12-09')
  })

  it('gives the night until 02:00 Madrid to the day before', () => {
    expect(madridBusinessDate(new Date('2026-12-10T00:30:00Z'))).toBe('2026-12-09')
    expect(madridBusinessDate(new Date('2026-12-10T01:00:00Z'))).toBe('2026-12-10')
  })

  it('follows summer time', () => {
    expect(madridBusinessDate(new Date('2026-07-01T23:30:00Z'))).toBe('2026-07-01')
  })
})

describe('lastDays', () => {
  it('lists the days that end on a date, oldest first, across a month', () => {
    expect(lastDays('2026-12-02', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02'])
  })
})

describe('shortDay', () => {
  it('names a date as the design does', () => {
    expect(shortDay('2026-11-21')).toBe('sáb 21 nov')
    expect(shortDay('2026-11-19')).toBe('jue 19 nov')
  })
})

describe('thisMonth', () => {
  it('runs from the first of the month to today', () => {
    expect(thisMonth('2026-12-09')).toEqual({ from: '2026-12-01', to: '2026-12-09' })
  })
})

describe('lastWeek', () => {
  it('is Monday to Sunday of the week before', () => {
    expect(lastWeek('2026-12-09')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(lastWeek('2026-12-07')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(lastWeek('2026-12-13')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
  })
})
