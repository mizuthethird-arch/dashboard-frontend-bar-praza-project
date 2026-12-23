import { describe, expect, it } from 'vitest'
import { isOffer, isOfferWindow, isRunning, priceAt, type Offer } from './offers'

const offer = (extra: Partial<Offer> = {}): Offer => ({
  price_cents: 240,
  days: [6, 7],
  starts_at: '12:00',
  ends_at: '14:00',
  channels: ['bar', 'table'],
  ...extra,
})
const at = (iso: string) => new Date(iso)

describe('isRunning', () => {
  it.each([
    ['one minute before the start', '2026-12-19T10:59:59Z', false],
    ['exactly at the start', '2026-12-19T11:00:00Z', true],
    ['one minute before the end', '2026-12-19T12:59:00Z', true],
    ['the last second', '2026-12-19T12:59:59Z', true],
    ['exactly at the end', '2026-12-19T13:00:00Z', false],
    ['on Sunday', '2026-12-20T11:30:00Z', true],
    ['on Friday', '2026-12-18T11:30:00Z', false],
    ['on Monday', '2026-12-21T11:30:00Z', false],
    ['at the start in summer', '2026-07-18T10:00:00Z', true],
    ['before the start in summer', '2026-07-18T09:59:00Z', false],
    ['at the end in summer', '2026-07-18T12:00:00Z', false],
  ])('%s: %s is %s', (_name, now, expected) => {
    expect(isRunning(offer(), 'bar', at(now))).toBe(expected)
  })

  it('runs until midnight when it ends at 24:00', () => {
    const night = offer({ days: [6], starts_at: '22:00', ends_at: '24:00' })
    expect(isRunning(night, 'bar', at('2026-12-19T22:59:59Z'))).toBe(true)
    expect(isRunning(night, 'bar', at('2026-12-19T23:00:00Z'))).toBe(false)
  })

  it('uses the weekday of Madrid when the UTC date is another', () => {
    const sunday = offer({ days: [7], starts_at: '00:00', ends_at: '24:00' })
    expect(isRunning(sunday, 'bar', at('2026-12-19T23:00:00Z'))).toBe(true)
    expect(isRunning(sunday, 'bar', at('2026-12-19T22:59:00Z'))).toBe(false)
    expect(isRunning(sunday, 'bar', at('2026-07-18T22:00:00Z'))).toBe(true)
    expect(isRunning(sunday, 'bar', at('2026-07-19T22:00:00Z'))).toBe(false)
  })

  it('does not run for another channel', () => {
    expect(isRunning(offer(), 'table', at('2026-12-19T11:30:00Z'))).toBe(true)
    expect(isRunning(offer(), 'phone', at('2026-12-19T11:30:00Z'))).toBe(false)
    expect(isRunning(offer(), 'app', at('2026-12-19T11:30:00Z'))).toBe(false)
  })
})

describe('priceAt', () => {
  const NOON = at('2026-12-19T11:30:00Z')

  it('is the normal price without offers', () => {
    expect(priceAt({ price_cents: 300 }, 'bar', NOON)).toBe(300)
    expect(priceAt({ price_cents: 300, offers: [] }, 'bar', NOON)).toBe(300)
  })

  it('is the lowest of the running offers', () => {
    const offers = [
      offer({ price_cents: 250 }),
      offer({ price_cents: 200 }),
      offer({ price_cents: 100, channels: ['app'] }),
      offer({ price_cents: 50, days: [1] }),
    ]
    expect(priceAt({ price_cents: 300, offers }, 'bar', NOON)).toBe(200)
  })

  it('never raises the price, and can be free', () => {
    const price = (cents: number) =>
      priceAt({ price_cents: 300, offers: [offer({ price_cents: cents })] }, 'bar', NOON)
    expect(price(400)).toBe(300)
    expect(price(0)).toBe(0)
  })
})

describe('the shape of an offer', () => {
  it('accepts a complete one', () => {
    expect(isOffer(offer())).toBe(true)
  })

  it.each([
    ['nothing', null],
    ['days that are not a list', { ...offer(), days: 6 }],
    ['a day in letters', { ...offer(), days: ['sat'] }],
    ['no start', { ...offer(), starts_at: null }],
    ['no end', { ...offer(), ends_at: undefined }],
    ['channels that are not a list', { ...offer(), channels: 'bar' }],
    ['an unknown channel', { ...offer(), channels: ['bar', 'web'] }],
  ])('refuses %s', (_name, row) => {
    expect(isOfferWindow(row)).toBe(false)
    expect(isOffer(row)).toBe(false)
  })

  it('refuses an offer without a price', () => {
    expect(isOffer({ ...offer(), price_cents: '240' })).toBe(false)
    expect(isOffer({ ...offer(), price_cents: undefined })).toBe(false)
  })
})
