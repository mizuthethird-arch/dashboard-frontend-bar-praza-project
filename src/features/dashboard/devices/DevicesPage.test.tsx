// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { passPin, pinAccepted, pinPrompt } from '../../../test/pin-prompt'
import { DevicesPage } from './DevicesPage'
import { DashboardServices, type DashboardServicesValue } from '../api/services'
import { createDashboardApi } from '../api/client'
import { DEVICES_ROUTE, LOGIN_ROUTE, TEAM_ROUTE } from '../../auth/routes'

type Call = { method: string; path: string; body?: unknown }
type Answer = (call: Call) => Response | Promise<Response>

// Answers every call the page makes to the devices API, and records them.
function stubDevices(answer: Answer) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const call: Call = {
        method: init.method ?? 'GET',
        path,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      }
      if (path.endsWith('/confirm-pin')) return pinAccepted()
      if (path === '/api/v1/stock') return json(403)
      calls.push(call)
      return answer(call)
    }),
  )
  return calls
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const listOf = (devices: unknown[]) => json(200, { devices })

const ID = '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f'
const PHONE_ID = '0b9d6f3a-2c1e-4f5a-8b7c-9d0e1f2a3b4c'
const OLD_ID = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f'

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

function device(overrides: Record<string, unknown> = {}) {
  return {
    id: ID,
    name: 'Tablet barra',
    kind: 'console_tablet',
    online: true,
    last_seen_at: minutesAgo(5),
    created_at: '2026-11-01T09:00:00.000Z',
    revoked: false,
    ...overrides,
  }
}

// Lets the pending request finish, so the page has drawn its answer.
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

function renderPage() {
  const services: DashboardServicesValue = {
    api: createDashboardApi('mock'),
    connect: () => () => {},
  }
  const router = createMemoryRouter(
    [
      {
        path: DEVICES_ROUTE,
        element: (
          <DashboardServices.Provider value={services}>
            <DevicesPage />
          </DashboardServices.Provider>
        ),
      },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [DEVICES_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
const dialogOf = () => screen.getByRole('dialog')

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the devices page', () => {
  it('shows the heading in the settings section and the five table columns', async () => {
    stubDevices(() => listOf([device()]))
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Dispositivos' })).toBeTruthy()
    expect(screen.getAllByText('Personal y ajustes').length).toBeGreaterThan(0)
    const headers = within(screen.getByRole('table'))
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(headers).toEqual(['Nombre', 'Uso', 'Estado', 'Última señal', 'Acción'])
  })

  it('labels the cells of its table for the phone cards', async () => {
    stubDevices(() => listOf([device()]))
    renderPage()
    await screen.findByText('Tablet barra')
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Nombre"')
  })

  it('lists each device with its use, its state and its last signal', async () => {
    stubDevices(() =>
      listOf([
        device(),
        device({
          id: PHONE_ID,
          name: 'Móvil de Xoán',
          kind: 'staff_phone',
          online: false,
          last_seen_at: minutesAgo(120),
        }),
        device({ id: OLD_ID, name: 'Tablet vieja', online: false, revoked: true }),
      ]),
    )
    renderPage()
    await screen.findByText('Tablet barra')

    const online = within(rowOf('Tablet barra'))
    expect(online.getByText('Consola')).toBeTruthy()
    expect(online.getByText('En línea')).toBeTruthy()
    expect(online.getByText('hace 5 min')).toBeTruthy()
    expect(online.getByRole('button', { name: 'Desconectar Tablet barra' })).toBeTruthy()

    const phone = within(rowOf('Móvil de Xoán'))
    expect(phone.getByText('Tomar pedido')).toBeTruthy()
    expect(phone.getByText('Sin conexión')).toBeTruthy()
    expect(phone.getByText('hace 2 h')).toBeTruthy()

    const revoked = within(rowOf('Tablet vieja'))
    expect(revoked.getByText('Desconectado')).toBeTruthy()
    expect(revoked.queryByRole('button')).toBeNull()
  })

  it('shows a device nobody has named as Sin nombre and one never seen as nunca', async () => {
    stubDevices(() => listOf([device({ name: null, last_seen_at: null })]))
    renderPage()

    const row = within((await screen.findByText('Sin nombre')).closest('tr') as HTMLElement)
    expect(row.getByText('nunca')).toBeTruthy()
  })

  it('says there are no devices yet when the list is empty', async () => {
    stubDevices(() => listOf([]))
    renderPage()

    expect(await screen.findByText('Todavía no hay dispositivos vinculados.')).toBeTruthy()
  })

  it('marks the list busy until its answer has arrived', async () => {
    stubDevices(() => listOf([device()]))
    renderPage()

    const list = screen.getByRole('region', { name: 'Dispositivos vinculados' })
    expect(list.getAttribute('aria-busy')).toBe('true')
    await screen.findByText('Tablet barra')
    expect(list.getAttribute('aria-busy')).toBe('false')
  })

  it('shows a failed list with a retry that asks the API again', async () => {
    let attempts = 0
    stubDevices(() => {
      attempts += 1
      return attempts === 1 ? json(500) : listOf([device()])
    })
    renderPage()

    expect(await screen.findByText('No se pudo cargar. Inténtalo de nuevo.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Tablet barra')).toBeTruthy()
    expect(attempts).toBe(2)
  })

  it('says the visitor may not see the devices, with no retry, when the API refuses', async () => {
    stubDevices(() => json(403))
    renderPage()

    expect(await screen.findByText('No tienes permiso para ver los dispositivos.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('sends the visitor to sign in when the session has ended', async () => {
    stubDevices(() => json(401))
    renderPage()

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('shows a name with markup in it as plain text', async () => {
    stubDevices(() => listOf([device({ name: '<b>Caja</b>' })]))
    renderPage()

    expect(await screen.findByText('<b>Caja</b>')).toBeTruthy()
    expect(document.querySelector('td b')).toBeNull()
  })

  it('moves the visitor to the name field from Vincular tablet', async () => {
    stubDevices(() => listOf([]))
    renderPage()
    await screen.findByText('Todavía no hay dispositivos vinculados.')

    fireEvent.click(screen.getByRole('button', { name: 'Vincular tablet' }))

    expect(document.activeElement).toBe(screen.getByLabelText('Nombre del dispositivo'))
  })

  it('asks before disconnecting, and keeps the device when the visitor cancels', async () => {
    const calls = stubDevices(() => listOf([device()]))
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    expect(dialogOf().textContent).toContain('Tablet barra')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  })

  it('returns the focus to the heading when the dialog closes', async () => {
    stubDevices(() => listOf([device()]))
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  })

  it('disconnects the device once the visitor confirms, then refreshes the list', async () => {
    let devices = [device(), device({ id: PHONE_ID, name: 'Móvil de Xoán', kind: 'staff_phone' })]
    const calls = stubDevices((call) => {
      if (call.method === 'DELETE') {
        devices = devices.filter((item) => call.path !== `/api/v1/devices/${item.id}`)
        return new Response(null, { status: 204 })
      }
      return listOf(devices)
    })
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    fireEvent.click(within(dialogOf()).getByRole('button', { name: 'Desconectar' }))
    await passPin()

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByText('Tablet barra')).toBeNull()
    expect(screen.getByText('Móvil de Xoán')).toBeTruthy()
    expect(calls.find((call) => call.method === 'DELETE')?.path).toBe(`/api/v1/devices/${ID}`)
  })

  it('sends one disconnect however many times the confirmation is pressed while it runs', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const calls = stubDevices(async (call) => {
      if (call.method !== 'DELETE') return listOf([device()])
      await gate
      return new Response(null, { status: 204 })
    })
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    const confirm = within(dialogOf()).getByRole('button', { name: 'Desconectar' })
    fireEvent.click(confirm)
    await passPin()
    fireEvent.click(confirm)
    release()
    await settle()

    expect(calls.filter((call) => call.method === 'DELETE')).toHaveLength(1)
  })

  it('keeps the dialog open with the reason when the API refuses the disconnect', async () => {
    stubDevices((call) => (call.method === 'DELETE' ? json(403) : listOf([device()])))
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    fireEvent.click(within(dialogOf()).getByRole('button', { name: 'Desconectar' }))
    await passPin()

    expect(await within(dialogOf()).findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe('No tienes permiso para esta acción.')
    expect(screen.getByText('Tablet barra')).toBeTruthy()
  })

  it('says the disconnect could not reach the API, and keeps the dialog open', async () => {
    stubDevices((call) => {
      if (call.method === 'DELETE') throw new TypeError('Failed to fetch')
      return listOf([device()])
    })
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    fireEvent.click(within(dialogOf()).getByRole('button', { name: 'Desconectar' }))
    await passPin()

    expect(await screen.findByText('No pudimos conectar con el servidor.')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('disconnects nothing when the PIN prompt is cancelled', async () => {
    const calls = stubDevices(() => listOf([device()]))
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    fireEvent.click(within(dialogOf()).getByRole('button', { name: 'Desconectar' }))
    fireEvent.click(within(pinPrompt()).getByRole('button', { name: 'Cancelar' }))

    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
    expect(dialogOf().textContent).toContain('Tablet barra')
  })

  it('closes the disconnect dialog on Escape without sending anything', async () => {
    const calls = stubDevices(() => listOf([device()]))
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    fireEvent.keyDown(dialogOf(), { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  })

  it('sends the visitor to sign in when the disconnect finds the session ended', async () => {
    stubDevices((call) => (call.method === 'DELETE' ? json(401) : listOf([device()])))
    renderPage()
    await screen.findByText('Tablet barra')

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar Tablet barra' }))
    fireEvent.click(within(dialogOf()).getByRole('button', { name: 'Desconectar' }))
    await passPin()

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('keeps the code button off until a name has been typed', async () => {
    stubDevices(() => listOf([]))
    renderPage()
    await screen.findByText('Todavía no hay dispositivos vinculados.')

    const generate = screen.getByRole('button', { name: 'Generar código' })
    expect(generate.hasAttribute('disabled')).toBe(true)

    fireEvent.change(screen.getByLabelText('Nombre del dispositivo'), {
      target: { value: 'Tablet terraza' },
    })

    expect(generate.hasAttribute('disabled')).toBe(false)
  })

  it('creates a code for the typed name and the chosen use, and shows it in two groups', async () => {
    const calls = stubDevices((call) =>
      call.method === 'POST'
        ? json(201, { code: '482917', expires_at: new Date(Date.now() + 600_000).toISOString() })
        : listOf([]),
    )
    renderPage()
    await screen.findByText('Todavía no hay dispositivos vinculados.')

    fireEvent.change(screen.getByLabelText('Nombre del dispositivo'), {
      target: { value: 'Tablet terraza' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generar código' }))
    await settle()

    expect(screen.getByText('482 917')).toBeTruthy()
    expect(screen.getByText(/Caduca en \d+:\d{2}/)).toBeTruthy()
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      kind: 'console_tablet',
      name: 'Tablet terraza',
    })
  })

  it('says a code could not be made when the API refuses it, and shows no code', async () => {
    stubDevices((call) => (call.method === 'POST' ? json(403) : listOf([])))
    renderPage()
    await screen.findByText('Todavía no hay dispositivos vinculados.')

    fireEvent.change(screen.getByLabelText('Nombre del dispositivo'), {
      target: { value: 'Tablet terraza' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generar código' }))
    await settle()

    expect(screen.getByRole('alert').textContent).toBe('No tienes permiso para esta acción.')
    expect(screen.queryByText(/^\d{3} \d{3}$/)).toBeNull()
  })

  it('sends the visitor to sign in when a code is asked for with the session ended', async () => {
    stubDevices((call) => (call.method === 'POST' ? json(401) : listOf([])))
    renderPage()
    await screen.findByText('Todavía no hay dispositivos vinculados.')

    fireEvent.change(screen.getByLabelText('Nombre del dispositivo'), {
      target: { value: 'Tablet terraza' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generar código' }))

    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})

describe('the settings subnav on the devices page', () => {
  it('links to the team page, and marks Dispositivos as the current page', async () => {
    stubDevices(() => listOf([]))
    renderPage()
    await screen.findByText('Todavía no hay dispositivos vinculados.')

    expect(screen.getByRole('link', { name: 'Equipo' }).getAttribute('href')).toBe(TEAM_ROUTE)
    expect(screen.getByRole('link', { name: 'Dispositivos' }).getAttribute('aria-current')).toBe(
      'page',
    )
  })
})
