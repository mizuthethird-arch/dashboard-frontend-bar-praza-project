import { describe, expect, it } from 'vitest'
import type { ConsoleBoard, ConsoleCard } from '../../../shared/api/console'
import {
  channelLabel,
  markLate,
  moveCard,
  nextMove,
  orderNumber,
  pickupText,
  printerWarning,
  soldOutChange,
  tableCall,
  venuePause,
} from './console-board'

const card = (overrides: Partial<ConsoleCard> = {}): ConsoleCard => ({
  id: 'o1',
  number: '44',
  channel: 'app',
  status: 'new',
  customer_name: 'Pablo',
  is_asap: false,
  pickup_at: '2026-12-11T20:35:00.000Z',
  placed_at: '2026-12-11T20:30:00.000Z',
  total_cents: 1600,
  minutes_waiting: 2,
  late: false,
  table_label: null,
  lines: [],
  ...overrides,
})

const board = (): ConsoleBoard => ({
  business_date: '2026-12-11',
  new: [card()],
  preparing: [card({ id: 'o2', status: 'preparing' })],
  ready: [card({ id: 'o3', status: 'ready' })],
})

describe('channelLabel', () => {
  it('names the known channels in Spanish', () => {
    expect(channelLabel('app')).toBe('App')
    expect(channelLabel('bar')).toBe('Barra')
    expect(channelLabel('table')).toBe('Mesa')
    expect(channelLabel('phone')).toBe('Teléfono')
    expect(channelLabel('whatsapp')).toBe('WhatsApp')
  })

  it('shows an unknown channel as it comes', () => {
    expect(channelLabel('fax')).toBe('fax')
  })
})

describe('orderNumber', () => {
  it('puts a hash before a bare number and leaves ticket codes alone', () => {
    expect(orderNumber('44')).toBe('#44')
    expect(orderNumber('B-12')).toBe('B-12')
  })
})

describe('pickupText', () => {
  it('shows the pickup time in Madrid', () => {
    expect(pickupText(card())).toBe('Recoger 21:35')
  })

  it('says "Lo antes posible" for an order without a time', () => {
    expect(pickupText(card({ is_asap: true }))).toBe('Lo antes posible')
    expect(pickupText(card({ pickup_at: null }))).toBe('Lo antes posible')
  })
})

describe('nextMove', () => {
  it('gives the one-tap move of each column', () => {
    expect(nextMove('new')).toEqual({ to: 'preparing', label: 'Empezar a preparar' })
    expect(nextMove('preparing')).toEqual({ to: 'ready', label: 'Marcar listo' })
    expect(nextMove('ready')).toEqual({ to: 'collected', label: 'Entregado' })
  })
})

describe('moveCard', () => {
  it('moves a card to the end of the next column', () => {
    const moved = moveCard(board(), 'o1', 'preparing')

    expect(moved.new).toEqual([])
    expect(moved.preparing.map((c) => c.id)).toEqual(['o2', 'o1'])
    expect(moved.preparing[1].status).toBe('preparing')
  })

  it('takes a collected card off the board', () => {
    const moved = moveCard(board(), 'o3', 'collected')

    expect(moved.ready).toEqual([])
  })

  it('leaves the board as it is for an unknown card', () => {
    const before = board()

    expect(moveCard(before, 'nope', 'ready')).toEqual(before)
  })
})

describe('markLate', () => {
  it('flags only the new orders it is told about', () => {
    const late = markLate(board(), new Set(['o1', 'o2']))

    expect(late.new.map((c) => c.late)).toEqual([true])
    expect(late.preparing.map((c) => c.late)).toEqual(board().preparing.map((c) => c.late))
  })

  it('gives back the same board when nothing is late', () => {
    const before = board()

    expect(markLate(before, new Set())).toBe(before)
  })
})

describe('venuePause', () => {
  it('reads a pause from a venue.status event', () => {
    expect(
      venuePause({ accepting_orders: false, paused_until: '2026-12-11T20:45:00.000Z' }),
    ).toEqual({ paused: true, until: '2026-12-11T20:45:00.000Z' })
  })

  it('reads an open venue and ignores broken data', () => {
    expect(venuePause({ accepting_orders: true, paused_until: null })).toEqual({
      paused: false,
      until: null,
    })
    expect(venuePause('nope')).toBeUndefined()
    expect(venuePause({ accepting_orders: 'no' })).toBeUndefined()
  })

  it('keeps no time when the pause has none', () => {
    expect(venuePause({ accepting_orders: false })).toEqual({ paused: true, until: null })
  })
})

describe('soldOutChange', () => {
  it('adds a sold-out product and removes it when it is back', () => {
    const out = soldOutChange([], { product_id: 'p1', is_available: false })

    expect(out).toEqual(['p1'])
    expect(soldOutChange(out, { product_id: 'p1', is_available: false })).toEqual(['p1'])
    expect(soldOutChange(out, { product_id: 'p1', is_available: true })).toEqual([])
  })

  it('ignores broken data', () => {
    expect(soldOutChange(['p1'], null)).toEqual(['p1'])
    expect(soldOutChange(['p1'], { product_id: 2, is_available: true })).toEqual(['p1'])
  })
})

describe('printerWarning', () => {
  const failed = (data: object = {}) =>
    printerWarning({ printer_name: 'Cocina', error: 'printer_offline', pending_jobs: 2, ...data })

  it.each([
    ['printer_offline', 'Impresora de cocina sin conexión · 2 comandas sin imprimir'],
    ['bridge_offline', 'Impresora de cocina sin conexión · 2 comandas sin imprimir'],
    ['paper_out', 'Impresora de cocina sin papel · 2 comandas sin imprimir'],
    ['printer_error', 'Impresora de cocina con un fallo · 2 comandas sin imprimir'],
    ['something_new', 'Impresora de cocina con un fallo · 2 comandas sin imprimir'],
  ])('explains %s', (error, text) => {
    expect(failed({ error })).toBe(text)
  })

  it('counts one order in singular', () => {
    expect(failed({ pending_jobs: 1 })).toBe(
      'Impresora de cocina sin conexión · 1 comanda sin imprimir',
    )
  })

  it('leaves out what the event does not say', () => {
    expect(failed({ printer_name: undefined })).toBe(
      'Impresora sin conexión · 2 comandas sin imprimir',
    )
    expect(failed({ pending_jobs: undefined })).toBe('Impresora de cocina sin conexión')
    expect(printerWarning({ error: 'paper_out' })).toBe('Impresora sin papel')
  })

  it.each([[undefined], [null], ['paper_out'], [{}], [{ error: 3 }]])('ignores %j', (data) => {
    expect(printerWarning(data)).toBeUndefined()
  })
})

describe('tableCall', () => {
  it.each([
    ['4', 'waiter', 'Mesa 4: llama al camarero'],
    ['4', 'bill', 'Mesa 4: pide la cuenta'],
    ['Mesa 4', 'bill', 'Mesa 4: pide la cuenta'],
    ['mesa alta', 'waiter', 'mesa alta: llama al camarero'],
    ['Terraza 2', 'waiter', 'Mesa Terraza 2: llama al camarero'],
  ])('says what the table %s wants with %s', (label, kind, text) => {
    expect(tableCall({ table_id: 't-4', table_label: label, kind })).toEqual({ text })
  })

  it.each([
    [undefined],
    [null],
    ['bill'],
    [{}],
    [{ kind: 'bill' }],
    [{ table_label: 4, kind: 'bill' }],
    [{ table_label: '4' }],
    [{ table_label: '4', kind: 'manager' }],
    [{ table_label: '4', kind: 'constructor' }],
    [{ table_label: '4', kind: 3 }],
  ])('ignores %j', (data) => {
    expect(tableCall(data)).toBeUndefined()
  })
})
