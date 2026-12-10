import { describe, expect, it } from 'vitest'
import {
  parseHours,
  parseOrders,
  parseProducts,
  parseReportsToday,
  parseSettings,
  parseVenueStatus,
} from './contracts'
import adminProducts from './recorded/admin-products.json'
import ordersList from './recorded/orders-list.json'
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

  it('reads GET /orders from bp-ordering, bar tickets and cancelled orders included', () => {
    const page = parseOrders(ordersList, Date.parse('2026-12-10T08:00:00Z'))
    expect(page.items.length).toBeGreaterThan(0)
    expect(page.items.every((order) => Number.isInteger(order.number))).toBe(true)
  })

  it('reads GET /admin/products from bp-catalog', () => {
    const page = parseProducts(adminProducts)
    expect(page.categories.length).toBeGreaterThan(0)
    expect(page.items.length).toBeGreaterThan(0)
  })
})
