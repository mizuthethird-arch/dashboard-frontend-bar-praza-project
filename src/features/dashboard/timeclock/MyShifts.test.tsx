// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ok, stubPanelApi } from '../../../test/panel-api'
import { MyShifts } from './MyShifts'

const ROTA = 'GET /api/v1/me/rota'
const TIPS = 'GET /api/v1/me/tips'
const CALENDAR = 'POST /api/v1/me/rota/calendar'
const URL_TEXT = 'https://bp.localhost/api/v1/rota/calendar/abc.ics'
const SHIFT = {
  id: 's1',
  staff_id: 'me',
  staff_name: 'Ana Ruiz',
  role: 'Cocina',
  starts_at: '2026-12-24T18:00:00.000Z',
  ends_at: '2026-12-24T23:30:00.000Z',
}

function open(routes: Parameters<typeof stubPanelApi>[0]) {
  const api = stubPanelApi(routes)
  const user = userEvent.setup()
  render(<MyShifts />, { wrapper: MemoryRouter })
  return { api, user }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('my shifts', () => {
  it('lists the next shifts and the tips received', async () => {
    open({
      [ROTA]: ok({ shifts: [SHIFT], has_calendar: true }),
      [TIPS]: ok({
        items: [
          { period_start: '2026-12-14', period_end: '2026-12-20', hours: 22.5, amount_cents: 4120 },
        ],
      }),
    })
    expect(await screen.findByText('jue 24 dic')).toBeTruthy()
    expect(screen.getByText('19:00–00:30 · Cocina')).toBeTruthy()
    expect(await screen.findByText('22,5 h · 41,20 €')).toBeTruthy()
    expect(screen.getByText(/Una dirección nueva anula la anterior/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear otra dirección' })).toBeTruthy()
  })

  it('says when there are no shifts and no tips yet', async () => {
    open({ [ROTA]: ok({ shifts: [], has_calendar: false }), [TIPS]: ok({ items: [] }) })
    expect(await screen.findByText('No tienes turnos publicados.')).toBeTruthy()
    expect(await screen.findByText('Todavía no se ha repartido ningún bote contigo.')).toBeTruthy()
  })

  it('creates the calendar address once and copies it', async () => {
    const { api, user } = open({
      [ROTA]: ok({ shifts: [], has_calendar: false }),
      [TIPS]: ok({ items: [] }),
      [CALENDAR]: ok({ url: URL_TEXT }, 201),
    })
    await user.click(await screen.findByRole('button', { name: 'Añadir a mi calendario' }))
    expect(await screen.findByText(URL_TEXT)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Copiar dirección' }))
    expect(await screen.findByText('Dirección copiada.')).toBeTruthy()
    expect(await navigator.clipboard.readText()).toBe(URL_TEXT)
    expect(api.sent(CALENDAR)).toHaveLength(1)
  })
})
