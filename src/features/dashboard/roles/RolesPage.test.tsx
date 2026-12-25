// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { LOGIN_ROUTE } from '../../auth/routes'
import { stubRolesApi, type Call } from '../../../test/roles-api'
import { passPin, pinPrompt } from '../../../test/pin-prompt'
import { permissionRow, renderRoles, settle } from '../../../test/roles-page-harness'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

// The checkbox of a role on a permission, named as the matrix names it.
const toggleOf = (label: string, role: string) =>
  screen.getByRole('checkbox', { name: `${label} · ${role}` }) as HTMLInputElement

const saveButton = () => screen.getByRole('button', { name: 'Guardar permisos' })
const discardButton = () => screen.getByRole('button', { name: 'Descartar' })
const putCalls = (calls: Call[]) => calls.filter((call) => call.method === 'PUT')

// Loads the page and waits for the matrix to be drawn.
async function openPage(override?: (call: Call) => Response | undefined) {
  const api = stubRolesApi({ override })
  const router = renderRoles()
  await screen.findByRole('heading', { level: 1, name: 'Roles y permisos' })
  await settle()
  return { ...api, router }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the roles page', () => {
  it('draws the title, the summary and the sidebar and settings tabs as the current page', async () => {
    await openPage()

    expect(screen.getByText('Personal · 4 roles · 5 permisos')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Roles y permisos' }).getAttribute('aria-current'),
    ).toBe('page')
    expect(screen.getByText('Personal y ajustes').closest('a')?.getAttribute('aria-current')).toBe(
      'page',
    )
  })

  it('shows the loading words until the roles arrive', async () => {
    stubRolesApi()
    renderRoles()

    expect(screen.getByRole('status').textContent).toContain('Cargando roles…')
    expect(await screen.findByRole('table')).toBeTruthy()
  })

  it('has one column per role, and marks a role the visitor made as personalizado', async () => {
    await openPage()

    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers[0]).toBe('Permiso')
    expect(headers.slice(1)).toEqual([
      'Encargado',
      'Sala y barra',
      'Cocina',
      'Turno de tardepersonalizado',
    ])
  })

  it('shows each permission under its group, with its label and key', async () => {
    await openPage()

    const table = within(screen.getByRole('table'))
    for (const group of ['Pedidos', 'Cobros', 'Administración', 'Gestión']) {
      expect(table.getByText(group)).toBeTruthy()
    }
    expect(table.getByText('Equipo, roles y PIN')).toBeTruthy()
    expect(table.queryByText('Gestionar personal')).toBeNull()
    expect(within(permissionRow('Ver pedidos y consola')).getByText('orders.view')).toBeTruthy()
  })

  it('shows the owner-locked permission as always held for the owner and owner-only for the rest', async () => {
    await openPage()

    const refund = within(permissionRow('Devoluciones'))
    expect(refund.getByText('Siempre')).toBeTruthy()
    expect(refund.getAllByText('Solo propietario')).toHaveLength(3)
    expect(screen.queryByRole('checkbox', { name: 'Devoluciones · Encargado' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: 'Devoluciones · Cocina' })).toBeNull()
  })

  it('shows the saved grants as checked boxes that can be changed', async () => {
    await openPage()

    expect(toggleOf('Cancelar pedidos', 'Sala y barra').checked).toBe(true)
    expect(toggleOf('Cancelar pedidos', 'Cocina').checked).toBe(false)
    expect(toggleOf('Ver pedidos y consola', 'Encargado').checked).toBe(true)
    expect(toggleOf('Carta, platos, precios y alérgenos', 'Turno de tarde').checked).toBe(true)
  })

  it('shows the empty words when there are no roles', async () => {
    stubRolesApi({ roles: [] })
    renderRoles()

    expect(await screen.findByText('Todavía no hay roles.')).toBeTruthy()
  })
})

describe('changing and saving the permissions', () => {
  it('counts a changed box as an unsaved change and sends the whole list once on save', async () => {
    const api = await openPage()
    expect(saveButton().getAttribute('aria-disabled')).toBe('true')

    fireEvent.click(toggleOf('Cancelar pedidos', 'Sala y barra'))
    expect(screen.getByText('1 cambio sin guardar')).toBeTruthy()
    expect(saveButton().getAttribute('aria-disabled')).toBe('false')

    fireEvent.click(saveButton())
    await passPin()

    expect(putCalls(api.calls)).toEqual([
      {
        method: 'PUT',
        path: '/api/v1/roles/7a1b2c3d-0000-4000-8000-000000000002/permissions',
        body: { permissions: ['orders.view'] },
      },
    ])
    expect(screen.getByText('Permisos guardados')).toBeTruthy()
    expect(screen.getByText('Sin cambios pendientes')).toBeTruthy()
  })

  it('sends one request when the save is pressed twice before it answers', async () => {
    const api = await openPage()
    fireEvent.click(toggleOf('Cancelar pedidos', 'Sala y barra'))

    fireEvent.click(saveButton())
    await passPin()
    fireEvent.click(saveButton())

    expect(putCalls(api.calls)).toHaveLength(1)
  })

  it('saves nothing when the PIN prompt is cancelled', async () => {
    const api = await openPage()
    fireEvent.click(toggleOf('Cancelar pedidos', 'Sala y barra'))

    fireEvent.click(saveButton())
    fireEvent.click(within(pinPrompt()).getByRole('button', { name: 'Cancelar' }))

    expect(putCalls(api.calls)).toHaveLength(0)
    expect(screen.getByText('1 cambio sin guardar')).toBeTruthy()
  })

  it('closes the saved notice when the visitor closes it', async () => {
    await openPage()
    fireEvent.click(toggleOf('Cancelar pedidos', 'Sala y barra'))
    fireEvent.click(saveButton())
    await passPin()
    expect(screen.getByText('Permisos guardados')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

    expect(screen.queryByText('Permisos guardados')).toBeNull()
  })

  it('drops the unsaved changes and keeps the focus on Descartar', async () => {
    const api = await openPage()
    fireEvent.click(toggleOf('Cancelar pedidos', 'Sala y barra'))
    discardButton().focus()

    fireEvent.click(discardButton())

    expect(toggleOf('Cancelar pedidos', 'Sala y barra').checked).toBe(true)
    expect(screen.getByText('Sin cambios pendientes')).toBeTruthy()
    expect(document.activeElement).toBe(discardButton())
    expect(putCalls(api.calls)).toHaveLength(0)
  })

  it('shows the owner-locked refusal in fixed words and keeps the change to correct', async () => {
    await openPage((call) =>
      call.method === 'PUT'
        ? json(422, {
            error: { code: 'owner_locked_permission', message: 'Texto interno del servidor' },
          })
        : undefined,
    )
    fireEvent.click(toggleOf('Cancelar pedidos', 'Sala y barra'))

    fireEvent.click(saveButton())
    await passPin()

    expect(screen.getByRole('alert').textContent).toBe(
      'El propietario debe conservar sus permisos bloqueados. No se ha guardado este rol.',
    )
    expect(screen.queryByText('Texto interno del servidor')).toBeNull()
    expect(screen.getByText('1 cambio sin guardar')).toBeTruthy()
  })

  it('sends the visitor to the sign-in when the session has ended on save', async () => {
    const router = await openPage((call) =>
      call.method === 'PUT' ? json(401, { error: { code: 'x', message: 'x' } }) : undefined,
    )
    fireEvent.click(toggleOf('Cancelar pedidos', 'Sala y barra'))

    fireEvent.click(saveButton())
    await passPin()

    expect(router.router.state.location.pathname).toBe(LOGIN_ROUTE)
  })
})

describe('the roles page when the roles cannot be read', () => {
  it('says the roles are not the visitor to see, with no retry, when the list is forbidden', async () => {
    stubRolesApi({ override: () => json(403, { error: { code: 'x', message: 'x' } }) })
    renderRoles()

    expect(await screen.findByText('No tienes permiso para ver los roles.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('offers a retry for a failed load, and draws the matrix when it works again', async () => {
    let calls = 0
    stubRolesApi({
      override: (call) => {
        if (call.path !== '/api/v1/roles') return undefined
        calls += 1
        return calls === 1
          ? json(500, { error: { code: 'x', message: 'Pila del servidor' } })
          : undefined
      },
    })
    renderRoles()

    expect(await screen.findByText('No se pudo cargar. Inténtalo de nuevo.')).toBeTruthy()
    expect(screen.queryByText('Pila del servidor')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByRole('table')).toBeTruthy()
  })

  it('sends the visitor to the sign-in when the session has ended on load', async () => {
    stubRolesApi({
      override: (call) => (call.path === '/api/v1/roles' ? json(401, {}) : undefined),
    })
    const router = renderRoles()

    await screen.findByText('Login page')
    expect(router.state.location.pathname).toBe(LOGIN_ROUTE)
  })
})
