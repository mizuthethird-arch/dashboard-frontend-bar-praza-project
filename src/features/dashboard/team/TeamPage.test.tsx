// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { DEVICES_ROUTE, LOGIN_ROUTE } from '../../auth/routes'
import { KITCHEN_ROLE_ID, stubTeamApi } from '../../../test/team-api'
import { ANTIA, IAGO, NOA, renderTeam, rowOf } from '../../../test/team-page-harness'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the team page', () => {
  it('draws the title, the summary line and the sidebar entry as the current page', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO, NOA] })
    renderTeam()

    expect(await screen.findByRole('heading', { level: 1, name: 'Equipo' })).toBeTruthy()
    expect(screen.getByText('Personal · 3 personas · 2 activas')).toBeTruthy()
    expect(screen.getByText('Personal y ajustes').closest('a')?.getAttribute('aria-current')).toBe(
      'page',
    )
  })

  it('shows the loading words until the people arrive', async () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()

    expect(screen.getByRole('status').textContent).toContain('Cargando equipo…')
    expect(await screen.findByText('Antía Varela')).toBeTruthy()
  })

  it('lists each person with the role, the last access, the PIN and the status', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO, NOA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    const antia = within(rowOf('Antía Varela'))
    expect(antia.getByText('antia@correo.example')).toBeTruthy()
    expect(antia.getByText('Sala y barra')).toBeTruthy()
    expect(antia.getByText('Bloqueado')).toBeTruthy()
    expect(antia.getByText('Activo')).toBeTruthy()
    expect(within(rowOf('Iago Lema')).getByText('PIN listo')).toBeTruthy()
    expect(within(rowOf('Iago Lema')).getByText('Nunca')).toBeTruthy()
    const noa = within(rowOf('Noa Fraga'))
    expect(noa.getByText('Sin PIN')).toBeTruthy()
    expect(noa.getByText('Desactivado')).toBeTruthy()
  })

  it('has the columns of the design, with the actions column named for screen readers', async () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers).toEqual(['Persona', 'Rol', 'Último acceso', 'PIN', 'Estado', 'Acciones'])
  })

  it('labels the cells of its table for the phone cards', async () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()
    await screen.findByText('Antía Varela')
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Persona"')
  })

  it('shows a hostile name as plain text, with no markup made from it', async () => {
    const hostile = { ...NOA, display_name: '<img src="x" onerror="alert(1)">' }
    stubTeamApi({ staff: [hostile] })
    renderTeam()

    expect(await screen.findByText('<img src="x" onerror="alert(1)">')).toBeTruthy()
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })

  it('shows the empty words and an invite button when nobody is on the team yet', async () => {
    stubTeamApi({ staff: [] })
    renderTeam()

    expect(await screen.findByText('Todavía no hay nadie en el equipo')).toBeTruthy()
    expect(screen.getByText('Personal · 0 personas · 0 activas')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Invitar persona' })).toHaveLength(2)
  })

  it('shows the failure words and asks again on Reintentar', async () => {
    let asked = 0
    stubTeamApi({
      staff: [ANTIA],
      override: ({ path }) => {
        if (path !== '/api/v1/staff') return undefined
        asked += 1
        return asked === 1 ? json(500) : undefined
      },
    })
    renderTeam()

    expect(await screen.findByText('No se pudo cargar el equipo')).toBeTruthy()
    expect(
      screen.getByText(
        'El servicio de identidad no responde. Tus cambios no se han perdido; vuelve a intentarlo en unos segundos.',
      ),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Antía Varela')).toBeTruthy()
  })

  it('shows the rate-limit words as they are, when the people are asked for too often', async () => {
    stubTeamApi({
      override: ({ path }) => (path === '/api/v1/staff' ? json(429, { error: {} }) : undefined),
    })
    renderTeam()

    expect(
      await screen.findByText('Demasiados intentos. Vuelve a intentarlo más tarde.'),
    ).toBeTruthy()
  })

  it('shows the sin-permiso words and no retry when the people are refused', async () => {
    stubTeamApi({
      override: ({ path }) => (path === '/api/v1/staff' ? json(403, { error: {} }) : undefined),
    })
    renderTeam()

    expect(await screen.findByText('No tienes permiso para ver el equipo.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('sends a visitor whose session ended to the login page', async () => {
    stubTeamApi({
      override: ({ path }) => (path === '/api/v1/staff' ? json(401, { error: {} }) : undefined),
    })
    const router = renderTeam()

    expect(await screen.findByText('Login page')).toBeTruthy()
    expect(router.state.location.pathname).toBe(LOGIN_ROUTE)
  })

  it('links to the devices page from the settings subnav, with Equipo as the current page', async () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    expect(screen.getByRole('link', { name: 'Dispositivos' }).getAttribute('href')).toBe(
      DEVICES_ROUTE,
    )
    expect(screen.getByRole('link', { name: 'Equipo' }).getAttribute('aria-current')).toBe('page')
  })

  it('gives every row its own ficha button and PIN button', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO, NOA] })
    renderTeam()
    await screen.findByText('Iago Lema')

    expect(screen.getAllByRole('button', { name: 'Ver ficha' })).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Restablecer PIN de Iago Lema' })).toBeTruthy()
  })
})

describe('searching and filtering the people', () => {
  it('keeps the people whose name or email matches the search', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO, NOA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'iago' } })

    expect(screen.queryByText('Antía Varela')).toBeNull()
    expect(screen.getByText('Iago Lema')).toBeTruthy()
  })

  it('keeps the people with the chosen role', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO, NOA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    fireEvent.change(screen.getByLabelText('Rol'), { target: { value: KITCHEN_ROLE_ID } })

    expect(screen.getByText('Iago Lema')).toBeTruthy()
    expect(screen.queryByText('Noa Fraga')).toBeNull()
  })

  it('keeps only the active people when Activos is chosen', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO, NOA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'active' } })

    expect(screen.queryByText('Noa Fraga')).toBeNull()
    expect(screen.getByText('Antía Varela')).toBeTruthy()
  })

  it('shows every person again when Todos is chosen after a narrower filter', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO, NOA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'inactive' } })
    expect(screen.queryByText('Antía Varela')).toBeNull()
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'all' } })

    expect(screen.getByText('Antía Varela')).toBeTruthy()
    expect(screen.getByText('Noa Fraga')).toBeTruthy()
  })

  it('says no one matches when the filters hide everyone', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO] })
    renderTeam()
    await screen.findByText('Antía Varela')

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'nadie' } })

    expect(screen.getByText('Ninguna persona coincide con la búsqueda.')).toBeTruthy()
  })

  it('offers the roles of the venue in the role filter, after Todos', async () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()
    await screen.findByText('Antía Varela')

    const options = within(screen.getByLabelText('Rol'))
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(options).toEqual(['Todos', 'Encargado', 'Sala y barra', 'Cocina'])
  })
})

describe('the locked PIN banner', () => {
  it('names the first locked person and opens the PIN reset for them', async () => {
    stubTeamApi({ staff: [IAGO, ANTIA] })
    renderTeam()

    expect(
      await screen.findByText('Antía Varela tiene el PIN bloqueado tras intentos fallidos.'),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer PIN' }))

    expect(screen.getByRole('dialog', { name: 'Restablecer PIN de Antía' })).toBeTruthy()
  })

  it('is not shown when nobody is locked', async () => {
    stubTeamApi({ staff: [IAGO, NOA] })
    renderTeam()
    await screen.findByText('Iago Lema')

    expect(screen.queryByRole('button', { name: 'Restablecer PIN' })).toBeNull()
  })
})
