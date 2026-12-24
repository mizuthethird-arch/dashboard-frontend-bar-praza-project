import { describe, expect, it } from 'vitest'
import type { StationBoard, StationTicket } from './kitchen-api'
import { allDay, pendingCards, recentCards, summaryOf, waitOf } from './kitchen-board'

const line = (name: string, qty: number) => ({
  id: name,
  name,
  qty,
  note: null,
  modifiers: [],
  routed: true,
})
const ticket = (id: string, minute: string, over: Partial<StationTicket> = {}): StationTicket => ({
  id,
  number: id,
  channel: 'dine_in',
  table_label: null,
  sent_at: `2026-12-23T20:${minute}:00.000Z`,
  ready_at: null,
  ready_by: null,
  lines: [line('Pulpo', 1), line('Tortilla', 2)],
  ...over,
})
const board = (name: string, tickets: StationTicket[], recent: StationTicket[]): StationBoard => ({
  station: { id: name, name, kind: 'kitchen' },
  tickets,
  recent,
})

describe('the kitchen board', () => {
  it('mixes the stations, oldest ticket first and last ready first', () => {
    const ready = (id: string, at: string) => ticket(id, '00', { ready_at: at })
    const boards = [
      board('Cocina', [ticket('2', '10')], [ready('8', '2026-12-23T20:01:00.000Z')]),
      board('Barra', [ticket('1', '05')], [ready('9', '2026-12-23T20:02:00.000Z')]),
    ]
    expect(pendingCards(boards).map((card) => [card.id, card.stationName])).toEqual([
      ['1', 'Barra'],
      ['2', 'Cocina'],
    ])
    expect(recentCards(boards).map((card) => card.id)).toEqual(['9', '8'])
  })

  it.each([
    ['20:00:00', '0:00', 'ok'],
    ['20:11:59', '11:59', 'ok'],
    ['20:12:00', '12:00', 'warn'],
    ['20:18:05', '18:05', 'late'],
    ['19:59:00', '0:00', 'ok'],
  ])('at %s says %s and is %s', (time, text, level) => {
    const now = new Date(`2026-12-23T${time}.000Z`)
    expect(waitOf('2026-12-23T20:00:00.000Z', now)).toEqual({ text, level })
  })

  it('adds up what is left to prepare', () => {
    const cards = pendingCards([board('Cocina', [ticket('1', '05'), ticket('2', '10')], [])])
    expect(allDay(cards)).toEqual([
      { name: 'Tortilla', qty: 4 },
      { name: 'Pulpo', qty: 2 },
    ])
    expect(
      allDay([{ ...cards[0], lines: [line('Zamburiñas', 1), line('Arroz', 1)] }])[0].name,
    ).toBe('Arroz')
    expect(summaryOf(cards[0])).toBe('1× Pulpo · 2× Tortilla')
  })
})
