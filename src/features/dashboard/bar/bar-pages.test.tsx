// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AUDIT_ENTRY, json, OWNER_ID, PROFILE, SETTINGS, stubBarApi } from '../../../test/bar-api'
import { removeScrollIntoView, stubScrollIntoView } from '../../../test/scroll-into-view'
import { LOGIN_ROUTE } from '../../auth/routes'
import { createDashboardApi } from '../api/client'
import { DashboardServices } from '../api/services'
import { AuditPage } from './AuditPage'
import { BarDataPage } from './BarDataPage'
import { BarOrdersPage } from './BarOrdersPage'

afterEach(() => {
  cleanup()
  removeScrollIntoView()
  vi.unstubAllGlobals()
})

function open(page: ReactNode) {
  const services = { api: createDashboardApi('mock'), connect: () => () => {} }
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <DashboardServices.Provider value={services}>{page}</DashboardServices.Provider>,
      },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}

type User = ReturnType<typeof userEvent.setup>

const sent = (fetcher: ReturnType<typeof stubBarApi>, method: string) =>
  fetcher.mock.calls.filter(([, init]) => init?.method === method)

async function typePin(user: User) {
  const dialog = await screen.findByRole('dialog', { name: 'Confirma con tu PIN' })
  await user.keyboard('482{Backspace}21')
  await user.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
}

async function editCity(user: User) {
  const city = await screen.findByLabelText('Ciudad')
  await user.clear(city)
  await user.type(city, 'Vigo')
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
}

const refusal = (status: number, error: object) => ({
  'POST /api/v1/staff/auth/confirm-pin': json({ error }, status),
})

describe('Datos del bar', () => {
  it('shows a loading state and then the saved data', async () => {
    stubBarApi()
    open(<BarDataPage />)
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeDefined()
    expect(((await screen.findByLabelText('Ciudad')) as HTMLInputElement).value).toBe('Lugo')
    expect(screen.queryByRole('link', { name: 'Cómo llegar' })).toBeNull()
  })

  it('has its tabs in one sideways row, with the current one in view', async () => {
    const { scroll } = stubScrollIntoView()
    stubBarApi()
    open(<BarDataPage />)
    const nav = await screen.findByRole('navigation', { name: 'Ajustes del bar' })
    expect(nav.classList.contains('overflow-x-auto')).toBe(true)
    expect(nav.classList.contains('flex-wrap')).toBe(false)
    expect(scroll.mock.contexts).toContain(within(nav).getByRole('link', { current: 'page' }))
  })

  it('asks for the PIN and then saves only what changed', async () => {
    const fetcher = stubBarApi({ 'PATCH /api/v1/venue': json({ ...PROFILE, city: 'Vigo' }) })
    const user = open(<BarDataPage />)
    await editCity(user)
    expect(sent(fetcher, 'PATCH')).toHaveLength(0)
    await typePin(user)
    expect(await screen.findByText('Cambios guardados.')).toBeDefined()
    expect(sent(fetcher, 'PATCH')[0][1]?.body).toBe('{"city":"Vigo"}')
    expect(sent(fetcher, 'PATCH')[0][1]?.headers).toMatchObject({ 'X-Pin-Confirmation': 'proof' })
  })

  it('sends nothing when the PIN dialog is cancelled', async () => {
    const fetcher = stubBarApi()
    const user = open(<BarDataPage />)
    await editCity(user)
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent(fetcher, 'PATCH')).toHaveLength(0)
  })

  it('says when there is nothing to save', async () => {
    stubBarApi()
    const user = open(<BarDataPage />)
    await user.click(await screen.findByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('No hay cambios que guardar.')).toBeDefined()
  })

  it('marks a wrong field and asks for no PIN', async () => {
    stubBarApi()
    const user = open(<BarDataPage />)
    await user.type(await screen.findByLabelText('Instagram'), 'instagram.com/x')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('Pega el enlace completo que empieza por https://')).toBeDefined()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('previews the visit card and changes the selects', async () => {
    stubBarApi()
    const user = open(<BarDataPage />)
    fireEvent.change(await screen.findByLabelText('Enlace de Google Maps'), {
      target: { value: 'https://maps.example/bar' },
    })
    expect(screen.getByRole('link', { name: 'Cómo llegar' })).toBeDefined()
    await user.selectOptions(screen.getByLabelText('País'), 'ES')
    await user.selectOptions(screen.getByLabelText('Idioma por defecto de la web'), 'gl')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('dialog')).toBeDefined()
  })

  it.each([
    [{ code: 'wrong_pin', attempts_left: 3 }, 401, 'PIN incorrecto. Quedan 3 intentos.'],
    [{ code: 'wrong_pin', attempts_left: 1 }, 401, 'PIN incorrecto. Queda 1 intento.'],
    [{ code: 'wrong_pin' }, 401, 'PIN incorrecto.'],
    [{ code: 'locked' }, 423, 'PIN bloqueado. Inténtalo más tarde.'],
    [{ code: 'locked', locked_until: '2026-12-07T22:00:00Z' }, 423, 'PIN bloqueado hasta las'],
    [{ code: 'forbidden' }, 403, 'No tienes permiso para cambiar los ajustes.'],
    [{ code: 'rate_limited' }, 429, 'Demasiados intentos.'],
    [{ code: 'boom' }, 500, 'No pudimos comprobar el PIN.'],
  ])('says why %o was refused and saves nothing', async (error, status, words) => {
    const fetcher = stubBarApi(refusal(status, error))
    const user = open(<BarDataPage />)
    await editCity(user)
    await typePin(user)
    expect((await screen.findByRole('alert')).textContent).toContain(words)
    expect(sent(fetcher, 'PATCH')).toHaveLength(0)
  })

  it('goes to sign-in when the session ended at the PIN', async () => {
    stubBarApi(refusal(401, { code: 'unauthorized' }))
    const user = open(<BarDataPage />)
    await editCity(user)
    await typePin(user)
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it.each([
    [422, 'Revisa los datos del bar.'],
    [403, 'No tienes permiso para esta acción.'],
  ])('keeps the typed value when the save answers %i', async (status, words) => {
    stubBarApi({ 'PATCH /api/v1/venue': json({}, status) })
    const user = open(<BarDataPage />)
    await editCity(user)
    await typePin(user)
    expect((await screen.findByRole('alert')).textContent).toBe(words)
    expect((screen.getByLabelText('Ciudad') as HTMLInputElement).value).toBe('Vigo')
  })

  it('goes to sign-in when the session ended at the save or the load', async () => {
    stubBarApi({ 'PATCH /api/v1/venue': json({}, 401) })
    const user = open(<BarDataPage />)
    await editCity(user)
    await typePin(user)
    expect(await screen.findByText('Login page')).toBeDefined()
    cleanup()
    stubBarApi({ 'GET /api/v1/venue/profile': json({}, 401) })
    open(<BarDataPage />)
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it('offers a retry when the data cannot be read', async () => {
    stubBarApi({ 'GET /api/v1/venue/profile': json({}, 500) })
    const user = open(<BarDataPage />)
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeDefined()
  })
})

describe('Pedidos, pagos y demo', () => {
  const demo = () => screen.findByRole('switch', { name: 'Modo demostración' })

  it('turns the demo mode on after the PIN', async () => {
    const fetcher = stubBarApi()
    const user = open(<BarOrdersPage />)
    await user.click(await demo())
    expect(sent(fetcher, 'PATCH')).toHaveLength(0)
    await typePin(user)
    expect(await screen.findByText(/Modo demostración activo/)).toBeDefined()
    expect((await demo()).getAttribute('aria-checked')).toBe('true')
    expect(sent(fetcher, 'PATCH')[0][1]?.body).toBe('{"demo_mode":true}')
  })

  it('turns online payment on after the PIN', async () => {
    const fetcher = stubBarApi()
    const user = open(<BarOrdersPage />)
    const online = await screen.findByRole('switch', { name: 'Pago online' })
    expect((online as HTMLButtonElement).disabled).toBe(false)
    await user.click(online)
    await typePin(user)
    expect(sent(fetcher, 'PATCH')[0][1]?.body).toBe('{"online_payment_enabled":true}')
  })

  it('leaves the switch as it was when the PIN is cancelled or the save fails', async () => {
    stubBarApi({ 'PATCH /api/v1/venue/settings': json({}, 500) })
    const user = open(<BarOrdersPage />)
    await user.click(await demo())
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    await user.click(await demo())
    await typePin(user)
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect((await demo()).getAttribute('aria-checked')).toBe(String(SETTINGS.demo_mode))
  })

  it('goes to sign-in when the session ended', async () => {
    stubBarApi({ 'PATCH /api/v1/venue/settings': json({}, 401) })
    const user = open(<BarOrdersPage />)
    await user.click(await demo())
    await typePin(user)
    expect(await screen.findByText('Login page')).toBeDefined()
    cleanup()
    stubBarApi(refusal(401, { code: 'unauthorized' }))
    const again = open(<BarOrdersPage />)
    await again.click(await demo())
    await typePin(again)
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it('offers a retry when the switches cannot be read', async () => {
    stubBarApi({ 'GET /api/v1/venue/settings': json({}, 500) })
    const user = open(<BarOrdersPage />)
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeDefined()
  })
})

describe('Auditoría', () => {
  const team = {
    'GET /api/v1/staff': json({
      staff: [
        {
          id: OWNER_ID,
          display_name: 'Carmen',
          email: 'carmen@correo.example',
          role: { id: OWNER_ID, key: 'owner', name: 'Encargado' },
          is_active: true,
          has_pin: true,
          pin_locked: false,
          last_access_at: null,
        },
      ],
    }),
    'GET /api/v1/roles': json({ roles: [] }),
  }

  it('lists who changed what and shows before and after', async () => {
    stubBarApi(team)
    const user = open(<AuditPage />)
    expect(await screen.findByRole('cell', { name: 'Carmen' })).toBeDefined()
    expect(screen.getByRole('cell', { name: 'Ciudad' })).toBeDefined()
    await user.click(screen.getByRole('button', { name: 'Ver cambio' }))
    const drawer = screen.getByRole('dialog', { name: 'Datos del bar' })
    expect(drawer.textContent).toContain('"Lugo"')
    expect(drawer.textContent).toContain('"Vigo"')
    await user.click(within(drawer).getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('labels the cells of its table for the phone cards', async () => {
    stubBarApi(team)
    open(<AuditPage />)
    await screen.findByRole('cell', { name: 'Carmen' })
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Hora"')
  })

  it('filters by person and by date', async () => {
    const other = { ...AUDIT_ENTRY, actor_id: 'someone', request_id: 'request-2' }
    stubBarApi({
      ...team,
      'GET /api/v1/venue/audit?limit=100': json({ entries: [AUDIT_ENTRY, other] }),
    })
    const user = open(<AuditPage />)
    await screen.findByRole('cell', { name: 'Carmen' })
    await user.selectOptions(screen.getByLabelText('Persona'), 'someone')
    expect(screen.queryByRole('cell', { name: 'Carmen' })).toBeNull()
    expect(screen.getByRole('cell', { name: 'Persona del equipo' })).toBeDefined()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2020-01-01' } })
    expect(screen.getByText('No hay cambios con estos filtros')).toBeDefined()
  })

  it('says when there is nothing yet', async () => {
    stubBarApi({ 'GET /api/v1/venue/audit?limit=100': json({ entries: [] }) })
    open(<AuditPage />)
    expect(await screen.findByText('Todavía no hay cambios')).toBeDefined()
  })

  it('offers a retry on failure and goes to sign-in on 401', async () => {
    stubBarApi({ 'GET /api/v1/venue/audit?limit=100': json({}, 500) })
    const user = open(<AuditPage />)
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    cleanup()
    stubBarApi({ 'GET /api/v1/venue/audit?limit=100': json({}, 401) })
    open(<AuditPage />)
    expect(await screen.findByText('Login page')).toBeDefined()
  })
})
