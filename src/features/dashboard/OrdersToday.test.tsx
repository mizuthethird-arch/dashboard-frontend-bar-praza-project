// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render as renderPlain, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { OrdersToday } from './OrdersToday'
import type { OrderRow } from './api/contracts'

const render = (ui: ReactElement) => renderPlain(ui, { wrapper: MemoryRouter })

const ROW: OrderRow = {
  id: 'o-7',
  number: 7,
  customerName: null,
  pickupAt: null,
  isLate: false,
  itemsCount: 3,
  totalCents: 1250,
  status: 'open',
  channel: 'bar',
}

function show(orders: OrderRow[]) {
  render(<OrdersToday orders={orders} error={undefined} loading={false} onRetry={() => {}} />)
}

describe('OrdersToday on the bp-ordering list', () => {
  afterEach(cleanup)

  it('shows a bar ticket with no name and no pickup time', () => {
    show([ROW])

    expect(screen.getByText('#7')).toBeTruthy()
    expect(screen.getByText('Sin nombre')).toBeTruthy()
    expect(screen.getByText('Sin hora')).toBeTruthy()
    expect(screen.getByText('ABIERTO')).toBeTruthy()
  })

  it.each([
    [3, 'artículos'],
    [1, 'artículo'],
  ])('names the count of %i for the cards and hides the word on desktop', (itemsCount, word) => {
    show([{ ...ROW, itemsCount }])

    expect(screen.getByRole('cell', { name: `${itemsCount} ${word}` })).toBeTruthy()
    expect(screen.getByText(word).className).toBe('xl:hidden')
  })

  it('shows paid and cancelled orders as plain text', () => {
    show([
      { ...ROW, id: 'a', number: 1, status: 'paid' },
      { ...ROW, id: 'b', number: 2, status: 'cancelled' },
    ])

    expect(screen.getByText('Pagado')).toBeTruthy()
    expect(screen.getByText('Cancelado').className).toContain('text-vino')
  })
})
