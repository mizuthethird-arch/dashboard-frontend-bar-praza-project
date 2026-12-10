import { describe, expect, it } from 'vitest'
import { parseHours, parseReportsToday, parseSettings, parseVenueStatus } from './contracts'
import reportsToday from './recorded/reports-today.json'
import venueHours from './recorded/venue-hours.json'
import venueSettings from './recorded/venue-settings.json'
import venueStatus from './recorded/venue-status.json'

describe('REQ-contracts: answers recorded from the services in Docker', () => {
  it('reads GET /reports/today from bp-reports', () => {
    expect(parseReportsToday(reportsToday).businessDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('reads GET /venue/status, /venue/hours and /venue/settings from bp-venue', () => {
    expect(typeof parseVenueStatus(venueStatus).demoMode).toBe('boolean')
    expect(parseHours(venueHours).groups.length).toBeGreaterThan(0)
    expect(parseSettings(venueSettings).minPrepMinutes).toBeGreaterThan(0)
  })
})
