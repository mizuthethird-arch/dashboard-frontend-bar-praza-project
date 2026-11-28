import { describe, expect, it } from 'vitest'
import { formatInviteDay, formatInviteDayTime } from './invite-dates'

// Winter time (UTC+1): 20:00 UTC is 21:00 in Madrid.
const WINTER = '2026-11-23T20:00:00.000Z'
// Summer time (UTC+2): 20:00 UTC is 22:00 in Madrid.
const SUMMER = '2026-07-01T20:00:00.000Z'

describe('formatInviteDayTime', () => {
  it('writes the day, the month and the Madrid time in Spanish', () => {
    expect(formatInviteDayTime(WINTER)).toBe('lun 23 nov a las 21:00')
  })

  it('uses summer time in Madrid when the date falls in it', () => {
    expect(formatInviteDayTime(SUMMER)).toBe('mié 1 jul a las 22:00')
  })

  it('writes midnight as 00:00, not 24:00', () => {
    expect(formatInviteDayTime('2026-11-22T23:00:00.000Z')).toBe('lun 23 nov a las 00:00')
  })
})

describe('formatInviteDay', () => {
  it('writes the day and the month without the time', () => {
    expect(formatInviteDay(WINTER)).toBe('lun 23 nov')
  })

  it('uses the Madrid date, so a late UTC time may be the next day', () => {
    expect(formatInviteDay('2026-11-22T23:30:00.000Z')).toBe('lun 23 nov')
  })
})
