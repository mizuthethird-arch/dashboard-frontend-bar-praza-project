// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { KpiCards } from './KpiCards'
import type { ReportsToday } from './api/contracts'

const TODAY: ReportsToday = {
  businessDate: '2026-12-10',
  orders: { total: 3, new: 1, inProgress: 1 },
  appSalesCents: 4200,
  avgTicketCents: 1400,
  avgTicketOrders: 3,
  appVsWhatsapp: { status: 'pending', daysCounted: 0, daysRequired: 7, appPct: null },
}

describe('the KPI cards on services', () => {
  afterEach(cleanup)

  it('always says the app sales are charged at the bar', () => {
    render(<KpiCards today={TODAY} error={undefined} onRetry={() => {}} />)

    expect(screen.getByText('Cobro en barra')).toBeTruthy()
  })

  it('shows a dash for the average ticket while nothing is billed', () => {
    render(
      <KpiCards
        today={{ ...TODAY, avgTicketCents: null, avgTicketOrders: 0 }}
        error={undefined}
        onRetry={() => {}}
      />,
    )

    const ticket = within(screen.getByRole('region', { name: 'Ticket medio' }))
    expect(ticket.getByText('—')).toBeTruthy()
    expect(ticket.getByText('0 pedidos')).toBeTruthy()
  })
})
