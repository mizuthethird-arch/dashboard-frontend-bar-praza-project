import { daysOf } from '../features/dashboard/rota/week'

export const RESERVATION = {
  id: 'r1',
  status: 'pending',
  name: 'Peña Celeste',
  phone: '+34 600 000 001',
  party_size: 8,
  starts_at: '2026-12-24T19:30:00.000Z',
  zone: 'terrace',
  table_label: 'T1+T2',
  note: 'Partido',
  source: 'web',
  created_at: '2026-12-24T08:00:00.000Z',
}
export const CONFIRMED = {
  ...RESERVATION,
  id: 'r2',
  status: 'confirmed',
  name: 'Carmen V.',
  phone: null,
  party_size: 1,
  zone: 'any',
  table_label: null,
  note: null,
  source: 'phone',
}
export const DAY = {
  date: '2026-12-24',
  count: 2,
  pending: 1,
  people: 9,
  capacity: 60,
  no_show_pct: 4,
  waiting: 3,
  items: [RESERVATION, CONFIRMED],
}
export const MATCH = {
  id: 'e1',
  title: 'Celta – Deportivo',
  category: 'football',
  starts_at: '2026-12-26T20:00:00.000Z',
  capacity: 60,
  rsvp_enabled: true,
}
export const CONCERT = {
  ...MATCH,
  id: 'e2',
  title: 'Concerto',
  category: 'music',
  starts_at: '2026-12-25T20:00:00.000Z',
  capacity: null,
}

const weekItem = (id: string, status: string, name: string, party_size: number, time: string) => ({
  id,
  status,
  name,
  party_size,
  starts_at: `2026-12-${time}:00.000Z`,
})
const THURSDAY = {
  count: 3,
  pending: 1,
  people: 13,
  items: [
    weekItem('r5', 'seated', 'Iago', 4, '24T12:00'),
    weekItem('r6', 'cancelled', 'Uxía', 3, '24T12:30'),
    weekItem('r7', 'no_show', 'Brais', 2, '24T13:00'),
    weekItem('r1', 'pending', 'Peña Celeste', 8, '24T19:30'),
    weekItem('r2', 'confirmed', 'Carmen V.', 1, '24T20:00'),
  ],
}
const FRIDAY = {
  count: 1,
  pending: 0,
  people: 1,
  items: [weekItem('r8', 'confirmed', 'Noa', 1, '25T20:00')],
}

/** The answer for the week of a Monday, with nothing on the days that are not given. */
export function weekFrom(monday: string, days: Record<string, object> = {}) {
  const dates = daysOf(monday)
  return {
    from: dates[0],
    to: dates[6],
    capacity: 60,
    days: dates.map((date) => ({
      date,
      count: 0,
      pending: 0,
      people: 0,
      items: [],
      ...days[date],
    })),
  }
}
export const WEEK = weekFrom('2026-12-21', { '2026-12-24': THURSDAY, '2026-12-25': FRIDAY })
