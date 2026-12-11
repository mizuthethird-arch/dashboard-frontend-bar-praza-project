import { describe, expect, it } from 'vitest'
import { whenText } from './movement-text'

describe('whenText', () => {
  it('says hoy for a movement of today in Madrid and the day for older ones', () => {
    const now = new Date('2026-12-10T22:30:00.000Z')
    expect(whenText('2026-12-10T09:30:00.000Z', now)).toEqual({ hour: '10:30', day: 'hoy' })
    expect(whenText('2026-12-09T23:30:00.000Z', now)).toEqual({ hour: '00:30', day: 'hoy' })
    expect(whenText('2026-12-09T22:30:00.000Z', now)).toEqual({ hour: '23:30', day: '09/12' })
    expect(whenText('2025-12-10T09:30:00.000Z', now)).toEqual({ hour: '10:30', day: '10/12' })
  })
})
