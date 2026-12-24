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
