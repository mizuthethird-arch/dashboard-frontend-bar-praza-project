// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { stubCustomersApi } from '../../../test/customers-api'
import {
  ACCESS_REQUEST,
  OVERDUE_REQUEST,
  stubDataRequestsApi,
} from '../../../test/data-requests-api'
import { CustomersPage } from './CustomersPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openTab() {
  const user = openPage(<CustomersPage />)
  await user.click(await screen.findByRole('tab', { name: 'Solicitudes de datos' }))
  return user
}

const rows = () => screen.getAllByRole('row').length - 1

describe('Solicitudes de datos', () => {
  it('lists the open requests first with kind, customer, state and deadline', async () => {
    stubDataRequestsApi()
    await openTab()
    const table = within(await screen.findByRole('table', { name: 'Solicitudes de datos' }))
    expect(table.getByText('Acceso')).toBeTruthy()
    expect(table.getByText('Borrado')).toBeTruthy()
    expect(table.getByText('Lucía')).toBeTruthy()
    expect(table.getByText('Sin nombre')).toBeTruthy()
    expect(table.getAllByText('Recibida')).toHaveLength(2)
    expect(table.getByText('Esperando pedidos')).toBeTruthy()
    expect(rows()).toBe(2)
  })

  it('filters with the segmented control and counts the open ones', async () => {
    stubDataRequestsApi()
    const user = await openTab()
    const group = within(await screen.findByRole('group', { name: 'Estado' }))
    expect(group.getByRole('button', { name: 'Pendientes (2)' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    await user.click(group.getByRole('button', { name: 'Completadas' }))
    expect(rows()).toBe(1)
    expect(screen.getByText('Completada')).toBeTruthy()
    await user.click(group.getByRole('button', { name: 'Todas' }))
    expect(rows()).toBe(3)
  })

  it('warns about requests that expire in less than 15 days', async () => {
    stubDataRequestsApi()
    await openTab()
    expect(await screen.findByText('1 solicitud vence en menos de 15 días.')).toBeTruthy()
  })

  it('warns in the plural and marks the days late of an overdue request', async () => {
    stubDataRequestsApi({
      'GET /api/v1/data-requests': json({
        requests: [OVERDUE_REQUEST, { ...OVERDUE_REQUEST, id: 'r8' }],
      }),
    })
    await openTab()
    expect(await screen.findByText('2 solicitudes vencen en menos de 15 días.')).toBeTruthy()
    expect(screen.getAllByText(/10 días de retraso/)).toHaveLength(2)
  })

  it('shows no warning and no delay when nothing is close', async () => {
    stubDataRequestsApi({ 'GET /api/v1/data-requests': json({ requests: [ACCESS_REQUEST] }) })
    await openTab()
    await screen.findByRole('table', { name: 'Solicitudes de datos' })
    expect(screen.queryByText(/vence/)).toBeNull()
    expect(screen.queryByText(/de retraso/)).toBeNull()
  })

  it('explains the steps of a request', async () => {
    stubDataRequestsApi()
    await openTab()
    const steps = within(await screen.findByRole('list', { name: 'Pasos de cada solicitud' }))
    expect(steps.getAllByRole('listitem')).toHaveLength(4)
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

  it('offers only reject on an erasure, and nothing on a closed request', async () => {
    stubDataRequestsApi()
    const user = await openTab()
    await screen.findByRole('table', { name: 'Solicitudes de datos' })
    expect(screen.queryByRole('button', { name: 'Atender solicitud de Sin nombre' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Rechazar solicitud de Sin nombre' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Completadas' }))
    expect(screen.queryAllByRole('button', { name: /solicitud de/ })).toHaveLength(0)
  })

  it('tells the owner when the request changed meanwhile', async () => {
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

  it('closes the dialog with Volver and with Escape without sending', async () => {
    const fetcher = stubDataRequestsApi()
    const user = await openTab()
    await user.click(await screen.findByRole('button', { name: 'Atender solicitud de Lucía' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Volver' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Atender solicitud de Lucía' }))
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
