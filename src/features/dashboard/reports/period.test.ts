import { describe, expect, it } from 'vitest'
import {
  changeText,
  isValidPeriod,
  periodFor,
  periodText,
  pointsText,
  previousPeriod,
} from './period'

describe('periodFor', () => {
  it('gives today, the last 7 days and the month so far', () => {
    expect(periodFor('today', '2026-11-21')).toEqual({ from: '2026-11-21', to: '2026-11-21' })
    expect(periodFor('week', '2026-11-21')).toEqual({ from: '2026-11-15', to: '2026-11-21' })
    expect(periodFor('month', '2026-11-21')).toEqual({ from: '2026-11-01', to: '2026-11-21' })
  })
})

describe('previousPeriod', () => {
  it('is the same number of days right before the period', () => {
    expect(previousPeriod({ from: '2026-11-15', to: '2026-11-21' })).toEqual({
      from: '2026-11-08',
      to: '2026-11-14',
    })
    expect(previousPeriod({ from: '2026-11-21', to: '2026-11-21' })).toEqual({
      from: '2026-11-20',
      to: '2026-11-20',
    })
    expect(previousPeriod({ from: '2026-03-01', to: '2026-03-10' })).toEqual({
      from: '2026-02-19',
      to: '2026-02-28',
    })
  })
})

describe('isValidPeriod', () => {
  it('needs both dates, in order, and at most 366 days', () => {
    expect(isValidPeriod({ from: '2026-11-01', to: '2026-11-01' })).toBe(true)
    expect(isValidPeriod({ from: '', to: '2026-11-01' })).toBe(false)
    expect(isValidPeriod({ from: '2026-11-01', to: '' })).toBe(false)
    expect(isValidPeriod({ from: '2026-11-02', to: '2026-11-01' })).toBe(false)
    expect(isValidPeriod({ from: '2025-11-21', to: '2026-11-21' })).toBe(true)
    expect(isValidPeriod({ from: '2025-11-20', to: '2026-11-21' })).toBe(false)
  })
})

describe('periodText', () => {
  it('writes a day, a range in a month and a range across months', () => {
    expect(periodText({ from: '2026-11-21', to: '2026-11-21' })).toBe('21 nov')
    expect(periodText({ from: '2026-11-15', to: '2026-11-21' })).toBe('15–21 nov')
    expect(periodText({ from: '2026-11-30', to: '2026-12-06' })).toBe('30 nov–6 dic')
  })
})

describe('changeText', () => {
  it('shows the percent change with its sign', () => {
    expect(changeText(251, 224)).toBe('+12 %')
    expect(changeText(90, 100)).toBe('−10 %')
    expect(changeText(100, 100)).toBe('0 %')
  })

  it('shows nothing when there is no base to compare', () => {
    expect(changeText(5, 0)).toBeNull()
    expect(changeText(null, 5)).toBeNull()
    expect(changeText(5, null)).toBeNull()
  })
})

describe('pointsText', () => {
  it('shows the difference in points', () => {
    expect(pointsText(92, 89)).toBe('+3 pts')
    expect(pointsText(80, 90)).toBe('−10 pts')
    expect(pointsText(90, 90)).toBe('0 pts')
    expect(pointsText(null, 90)).toBeNull()
    expect(pointsText(90, null)).toBeNull()
  })
})
