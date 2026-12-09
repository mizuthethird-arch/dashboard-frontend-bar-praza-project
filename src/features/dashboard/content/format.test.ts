import { describe, expect, it } from 'vitest'
import { fromLocalInput, toLocalInput, whenLabel } from './format'

describe('content format', () => {
  it('words a start in the venue clock', () => {
    expect(whenLabel('2026-11-28T20:00:00.000Z')).toBe('sáb 28 nov · 21:00')
  })

  it('turns instants into datetime-local values and back', () => {
    expect(toLocalInput(null)).toBe('')
    expect(fromLocalInput('')).toBeNull()
    const iso = '2026-12-05T20:30:00.000Z'
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso)
  })
})
