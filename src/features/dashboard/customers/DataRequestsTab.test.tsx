// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { stubCustomersApi } from '../../../test/customers-api'
import { ACCESS_REQUEST, DONE_REQUEST, stubDataRequestsApi } from '../../../test/data-requests-api'
import { CustomersPage } from './CustomersPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openTab(permissions?: string[]) {
  const user = openPage(<CustomersPage />, permissions)
  await user.click(await screen.findByRole('tab', { name: 'Solicitudes de datos' }))
  return user
}

describe('Solicitudes de datos', () => {
  it('lists the requests with kind, customer, state and deadline', async () => {
    stubDataRequestsApi()
    await openTab()
    const table = within(await screen.findByRole('table', { name: 'Solicitudes de datos' }))
    expect(table.getAllByText('Acceso')).toHaveLength(2)
    expect(table.getByText('Supresión')).toBeTruthy()
    expect(table.getAllByText('Lucía')).toHaveLength(2)
    expect(table.getByText('Sin nombre')).toBeTruthy()
    expect(table.getByText('Pendiente')).toBeTruthy()
    expect(table.getByText('Esperando pedidos')).toBeTruthy()
    expect(table.getByText('Atendida')).toBeTruthy()
  })

  it('marks an overdue open request and not a closed one', async () => {
    const late = { ...ACCESS_REQUEST, id: 'r9', due_at: '2020-01-01T00:00:00.000Z' }
    stubDataRequestsApi({
      'GET /api/v1/data-requests': json({
        requests: [late, { ...DONE_REQUEST, due_at: '2020-01-01T00:00:00.000Z' }],
      }),
    })
    await openTab()
    expect(await screen.findAllByText('Vencida')).toHaveLength(1)
  })

  it('filters by state', async () => {
    const fetcher = stubDataRequestsApi({
      'GET /api/v1/data-requests?status=done': json({ requests: [DONE_REQUEST] }),
    })
    const user = await openTab()
    await screen.findByRole('table', { name: 'Solicitudes de datos' })
    await user.selectOptions(screen.getByLabelText('Estado'), 'done')
    await vi.waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2))
    expect(fetcher.mock.calls.map(([url]) => url)).toContain('/api/v1/data-requests?status=done')
  })

  it('says when there are no requests', async () => {
    stubDataRequestsApi({ 'GET /api/v1/data-requests': json({ requests: [] }) })
    await openTab()
    expect(await screen.findByText('No hay solicitudes con este estado.')).toBeTruthy()
  })

  it('closes an access request as attended with a note', async () => {
    const fetcher = stubDataRequestsApi()
    const user = await openTab()
    await user.click(await screen.findByRole('button', { name: 'Atender solicitud de Lucía' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Nota'), 'Enviado')
    await user.click(dialog.getByRole('button', { name: 'Confirmar' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const call = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(call?.[0]).toBe('/api/v1/data-requests/r1')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ status: 'done', note: 'Enviado' })
  })

  it('rejects a request', async () => {
    const fetcher = stubDataRequestsApi()
    const user = await openTab()
    await user.click(await screen.findByRole('button', { name: 'Rechazar solicitud de Lucía' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const call = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ status: 'rejected' })
  })

  it('offers only reject on an erasure that is not finished, and nothing on a closed request', async () => {
    stubDataRequestsApi()
    await openTab()
    await screen.findByRole('table', { name: 'Solicitudes de datos' })
    expect(screen.queryByRole('button', { name: 'Atender solicitud de Sin nombre' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Rechazar solicitud de Sin nombre' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /solicitud de/ })).toHaveLength(3)
  })

  it('keeps the dialog open and says so when the request changed meanwhile', async () => {
    stubDataRequestsApi({
      'PATCH /api/v1/data-requests/r1': () => new Response(null, { status: 409 }),
    })
    const user = await openTab()
    await user.click(await screen.findByRole('button', { name: 'Atender solicitud de Lucía' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }))
    expect(
      await screen.findByText('La solicitud ya estaba cerrada. Se ha actualizado la lista.'),
    ).toBeTruthy()
  })

  it('says the save failed on a server error and lets the owner try again', async () => {
    stubDataRequestsApi({
      'PATCH /api/v1/data-requests/r1': () => new Response(null, { status: 500 }),
    })
    const user = await openTab()
    await user.click(await screen.findByRole('button', { name: 'Atender solicitud de Lucía' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
    expect(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }),
    ).toBeTruthy()
  })

  it('closes the dialog with Volver', async () => {
    stubDataRequestsApi()
    const user = await openTab()
    await user.click(await screen.findByRole('button', { name: 'Atender solicitud de Lucía' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Volver' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('closes the dialog with Escape and sends nothing', async () => {
    const fetcher = stubDataRequestsApi()
    const user = await openTab()
    await user.click(await screen.findByRole('button', { name: 'Atender solicitud de Lucía' }))
    await user.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
  })

  it('shows the failure and retries', async () => {
    let fail = true
    stubDataRequestsApi({
      'GET /api/v1/data-requests': () =>
        fail ? new Response(null, { status: 500 }) : json({ requests: [ACCESS_REQUEST] })(),
    })
    const user = await openTab()
    const retry = await screen.findByRole('button', { name: /reintentar/i })
    fail = false
    await user.click(retry)
    expect(await screen.findByText('Lucía')).toBeTruthy()
  })

  it('sends a closed session to sign-in', async () => {
    stubDataRequestsApi({ 'GET /api/v1/data-requests': () => new Response(null, { status: 401 }) })
    await openTab()
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('does not show the tab without customers.privacy', async () => {
    stubCustomersApi()
    openPage(<CustomersPage />, ['customers.view'])
    await screen.findByRole('heading', { name: 'Clientes' })
    expect(screen.queryByRole('tab', { name: 'Solicitudes de datos' })).toBeNull()
  })

  it('goes back to the customer list from the tab', async () => {
    stubDataRequestsApi()
    const user = await openTab()
    await user.click(screen.getByRole('tab', { name: 'Clientes' }))
    expect(await screen.findByText('Ningún cliente con estos filtros.')).toBeTruthy()
  })
})
