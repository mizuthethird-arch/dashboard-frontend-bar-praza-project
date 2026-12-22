import { describe, expect, it } from 'vitest'
import type { Ticket } from './take-order-api'
import { ticketName } from './ticket-name'

const TABLES = [{ id: 'tb4', label: 'Mesa 4', zone: 'Terraza' }]

const ticket = (overrides: Partial<Ticket>): Ticket => ({
  id: 't1',
  number: '12',
  channel: 'table',
  table_id: null,
  customer_name: null,
  total_cents: 0,
  lines: [],
  ...overrides,
})

describe('ticketName', () => {
  it.each<[string, Partial<Ticket>, string]>([
    ['a bar ticket', { channel: 'bar' }, 'Barra'],
    ['a phone ticket with a name', { channel: 'phone', customer_name: 'Xan' }, 'Teléfono · Xan'],
    ['a phone ticket without a name', { channel: 'phone' }, 'Teléfono'],
    ['a phone ticket with an empty name', { channel: 'phone', customer_name: '' }, 'Teléfono'],
    ['a known table', { table_id: 'tb4' }, 'Mesa 4'],
    ['an unknown table', { table_id: 'tb9' }, 'Mesa'],
    ['a table ticket without a table', { table_id: null }, 'Mesa'],
  ])('names %s', (_case, overrides, name) => {
    expect(ticketName(ticket(overrides), TABLES)).toBe(name)
  })
})
