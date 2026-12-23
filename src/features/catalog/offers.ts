import { isRecord } from '../auth/device'

export const CHANNELS = ['bar', 'table', 'phone', 'app'] as const
export type OrderChannel = (typeof CHANNELS)[number]

/** When and where a price runs, in Madrid time. The start is included and the end is not. */
export type OfferWindow = {
  /** ISO weekdays: 1 is Monday. */
  days: number[]
  starts_at: string
  /** 24:00 is the end of the day. */
  ends_at: string
  channels: OrderChannel[]
}

export type Offer = OfferWindow & { price_cents: number }

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MADRID_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Europe/Madrid' })
const MADRID_TIME = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/Madrid',
})

const isChannel = (value: unknown) => CHANNELS.some((channel) => channel === value)

export const isOfferWindow = (row: unknown): row is OfferWindow =>
  isRecord(row) &&
  Array.isArray(row.days) &&
  row.days.every((day) => typeof day === 'number') &&
  typeof row.starts_at === 'string' &&
  typeof row.ends_at === 'string' &&
  Array.isArray(row.channels) &&
  row.channels.every(isChannel)

export const isOffer = (row: unknown): row is Offer =>
  isOfferWindow(row) && 'price_cents' in row && typeof row.price_cents === 'number'

/** Whether an offer runs at that instant for an order of that channel. */
export function isRunning(offer: OfferWindow, channel: OrderChannel, now: Date): boolean {
  const day = WEEKDAYS.indexOf(MADRID_DAY.format(now)) + 1
  const time = MADRID_TIME.format(now)
  return (
    offer.channels.includes(channel) &&
    offer.days.includes(day) &&
    offer.starts_at <= time &&
    time < offer.ends_at
  )
}

/** What a size costs at that instant: the lowest running offer, never more than the normal price. */
export function priceAt(
  size: { price_cents: number; offers?: Offer[] },
  channel: OrderChannel,
  now: Date,
): number {
  const running = (size.offers ?? []).filter((offer) => isRunning(offer, channel, now))
  return Math.min(size.price_cents, ...running.map((offer) => offer.price_cents))
}
