// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { RotaPage } from './RotaPage'

const ROTA = 'GET /api/v1/rota'
const PUBLISH = 'PUT /api/v1/rota'
const PEOPLE = [
  { id: 'brais', name: 'Brais Otero' },
  { id: 'iago', name: 'Iago Lema' },
]
const SHIFT = {
  id: 's1',
  staff_id: 'brais',
  staff_name: 'Brais Otero',
  role: 'Cocina',
  starts_at: '2026-12-21T11:00:00.000Z',
  ends_at: '2026-12-21T15:00:00.000Z',
}
const FREE = {
  ...SHIFT,
  id: 's2',
  staff_id: null,
  staff_name: null,
  role: 'Sala y barra',
  starts_at: '2026-12-21T10:00:00.000Z',
}
const rota = (shifts: object[] = [SHIFT]) => ({
  week: '2026-12-21',
  published_at: null,
  shifts,
  people: PEOPLE,
})

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const day = (name: string) => within(screen.getByRole('region', { name }))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T11:00:00Z'), toFake: ['Date'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the rota page', () => {
  it('shows each shift on its day, by start time, and the hours of everyone', async () => {
    stubPanelApi({ [ROTA]: ok(rota([SHIFT, FREE])) })
    openPage(<RotaPage />)

    await screen.findByText('Hay 1 turno sin cubrir.')
    const cards = day('lun 21 dic').getAllByRole('listitem')
    expect(cards.map((card) => card.textContent)).toEqual([
      'Sin cubrir11:00–16:00Sala y barraQuitar',
      'Brais Otero12:00–16:00CocinaQuitar',
    ])
    const hours = within(screen.getByRole('table', { name: 'Horas planificadas' }))
    expect(hours.getByRole('row', { name: 'Iago Lema 0 h' })).toBeTruthy()
    expect(button('Publicar cuadrante').disabled).toBe(true)
  })

  it('adds a shift, keeps the week in place while it is a draft, and publishes it', async () => {
    const api = stubPanelApi({ [ROTA]: ok(rota([])), [PUBLISH]: ok(rota()) })
    const user = openPage(<RotaPage />)
    await screen.findByText(/No hay turnos esta semana/)

    await user.click(button('Añadir turno'))
    await user.selectOptions(screen.getByLabelText('Persona'), 'Brais Otero')
    await user.selectOptions(screen.getByLabelText('Día'), 'mar 22 dic')
    await user.selectOptions(screen.getByLabelText('Rol'), 'Encargado')
    await user.click(button('Añadir'))
    expect(day('mar 22 dic').getByText('Brais Otero')).toBeTruthy()
    expect(button('Semana siguiente').disabled).toBe(true)

    await user.click(button('Publicar cuadrante'))
    await screen.findByText(/Cuadrante publicado/)
    expect(api.sent(PUBLISH)).toEqual([
      {
        week: '2026-12-21',
        shifts: [
          {
            staff_id: 'brais',
            role: 'Encargado',
            starts_at: '2026-12-22T11:00:00.000Z',
            ends_at: '2026-12-22T15:00:00.000Z',
          },
        ],
      },
    ])
    expect(button('Semana siguiente').disabled).toBe(false)
  })

  it('refuses a shift without times, or that ends when it starts', async () => {
    stubPanelApi({ [ROTA]: ok(rota([])) })
    const user = openPage(<RotaPage />)
    await user.click(await screen.findByRole('button', { name: 'Añadir turno' }))

    await user.clear(screen.getByLabelText('Empieza'))
    await user.click(button('Añadir'))
    expect(screen.getByRole('alert').textContent).toBe('Escribe a qué hora empieza y acaba.')
    await user.type(screen.getByLabelText('Empieza'), '16:00')
    await user.click(button('Añadir'))
    expect(screen.getByRole('alert').textContent).toBe('El turno tiene que acabar a otra hora.')
    await user.clear(screen.getByLabelText('Acaba'))
    await user.type(screen.getByLabelText('Acaba'), '18:00')
    await user.click(button('Añadir'))
    expect(day('lun 21 dic').getByText('Sin cubrir')).toBeTruthy()
  })

  it('keeps the draft when two shifts overlap, and drops it on request', async () => {
    stubPanelApi({ [ROTA]: ok(rota()), [PUBLISH]: refused(409, 'shifts_overlap') })
    const user = openPage(<RotaPage />)
    await user.click(await screen.findByRole('button', { name: /Quitar el turno de Brais/ }))
    expect(screen.queryByRole('button', { name: /Quitar el turno/ })).toBeNull()

    await user.click(button('Publicar cuadrante'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Una persona tiene dos turnos a la vez.',
    )
    await user.click(button('Descartar cambios'))
    expect(screen.getByRole('button', { name: /Quitar el turno de Brais/ })).toBeTruthy()
  })

  it('copies the shifts of the week before', async () => {
    const api = stubPanelApi({ [ROTA]: ok(rota([FREE, { ...SHIFT, staff_id: 'gone' }])) })
    const user = openPage(<RotaPage />)
    await user.click(await screen.findByRole('button', { name: 'Copiar semana anterior' }))
    await screen.findByText(/Borrador sin publicar/)
    expect(api.queries(ROTA)).toEqual(['week=2026-12-21', 'week=2026-12-14'])
  })

  it('moves between weeks', async () => {
    const api = stubPanelApi({ [ROTA]: ok(rota([FREE, { ...FREE, id: 's3' }])) })
    const user = openPage(<RotaPage />)
    await screen.findByText('Hay 2 turnos sin cubrir.')
    await user.click(button('Semana siguiente'))
    expect(screen.getByText('lun 28 dic a dom 3 ene')).toBeTruthy()
    await user.click(button('Semana anterior'))
    await waitFor(() => expect(api.queries(ROTA)).toContain('week=2026-12-28'))
    expect(screen.getByText('lun 21 dic a dom 27 dic')).toBeTruthy()
  })

  it('closes the dialog without adding', async () => {
    stubPanelApi({ [ROTA]: ok(rota()) })
    const user = openPage(<RotaPage />)
    await user.click(await screen.findByRole('button', { name: 'Añadir turno' }))
    await user.click(button('Cancelar'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('names someone who left the team by their published shift', async () => {
    stubPanelApi({ [ROTA]: ok(rota([{ ...SHIFT, staff_id: 'gone', staff_name: 'Uxía' }])) })
    openPage(<RotaPage />)
    expect(await screen.findByText('Uxía')).toBeTruthy()
  })

  it('sends a signed-out visitor to the login, and offers a retry for a failure', async () => {
    const { routes } = stubPanelApi({ [ROTA]: refused(500, 'internal') })
    const user = openPage(<RotaPage />)
    await screen.findByText('No se pudo cargar. Inténtalo de nuevo.')
    routes[ROTA] = refused(401, 'unauthorized')
    await user.click(button('Reintentar'))
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})
