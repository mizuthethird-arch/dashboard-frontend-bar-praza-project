// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { LUCIA, stubCustomersApi } from '../../../test/customers-api'
import { CustomersPage } from './CustomersPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const table = () => within(screen.getByRole('table'))
const urls = (fetcher: ReturnType<typeof stubCustomersApi>) =>
  fetcher.mock.calls.map(([url]) => url)

describe('CustomersPage', () => {
  it('lists the customers with masked phones, kind and order count', async () => {
    stubCustomersApi()
    openPage(<CustomersPage />)
    expect(await screen.findByRole('heading', { name: 'Clientes' })).toBeTruthy()
    expect(await screen.findByText('Lucía')).toBeTruthy()
    expect(table().getByText('··· ··· 731')).toBeTruthy()
    expect(table().getByText('Cuenta')).toBeTruthy()
    expect(table().getByText('Invitado')).toBeTruthy()
    expect(table().getByText('Sin nombre')).toBeTruthy()
    expect(table().getByText('23')).toBeTruthy()
  })

  it('labels the cells of its table for the phone cards', async () => {
    stubCustomersApi()
    openPage(<CustomersPage />)
    await screen.findByText('Lucía')
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Nombre"')
  })

  it('filters by kind and searches by name', async () => {
    const fetcher = stubCustomersApi({
      '/api/v1/customers?kind=guest': json({ items: [], next_cursor: null }),
      '/api/v1/customers?q=ramon': json({ items: [], next_cursor: null }),
    })
    const user = openPage(<CustomersPage />)
    await screen.findByText('Lucía')
    await user.selectOptions(screen.getByLabelText('Tipo'), 'guest')
    await screen.findByText('Ningún cliente con estos filtros.')
    await user.selectOptions(screen.getByLabelText('Tipo'), '')
    await user.type(screen.getByLabelText('Buscar por nombre o últimos 3 dígitos'), 'ramon')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(await screen.findByText('Ningún cliente con «ramon».')).toBeTruthy()
    expect(urls(fetcher)).toContain('/api/v1/customers?kind=guest')
    expect(urls(fetcher)).toContain('/api/v1/customers?q=ramon')
  })

  it('pages forward and back with the cursor', async () => {
    const fetcher = stubCustomersApi()
    const user = openPage(<CustomersPage />)
    await screen.findByText('Lucía')
    expect((screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await vi.waitFor(() => expect(screen.queryByText('Lucía')).toBeNull())
    expect((screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    await user.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(await screen.findByText('Lucía')).toBeTruthy()
    expect(urls(fetcher)).toContain('/api/v1/customers?cursor=page2')
  })

  it('opens a customer with first order and usual items', async () => {
    stubCustomersApi()
    const user = openPage(<CustomersPage />)
    await screen.findByText('Lucía')
    await user.click(screen.getByRole('button', { name: 'Ver Lucía' }))
    const detail = within(await screen.findByRole('region', { name: 'Ficha de Lucía' }))
    expect(detail.getByText('Cliente con cuenta')).toBeTruthy()
    expect(await detail.findByText('Croquetas de jamón')).toBeTruthy()
    expect(detail.getByText('×14')).toBeTruthy()
    expect(detail.getByText('l···@example.test')).toBeTruthy()
    await user.click(detail.getByRole('button', { name: 'Cerrar ficha' }))
    expect(screen.queryByRole('region', { name: 'Ficha de Lucía' })).toBeNull()
  })

  it('says when a customer is no longer there', async () => {
    stubCustomersApi({
      [`/api/v1/customers/${LUCIA.id}`]: () => new Response(null, { status: 404 }),
    })
    const user = openPage(<CustomersPage />)
    await screen.findByText('Lucía')
    await user.click(screen.getByRole('button', { name: 'Ver Lucía' }))
    expect(await screen.findByText('Este cliente ya no existe.')).toBeTruthy()
  })

  it('shows the failure and retries when the list does not load', async () => {
    let fail = true
    stubCustomersApi({
      '/api/v1/customers': () =>
        fail ? new Response(null, { status: 500 }) : json({ items: [LUCIA], next_cursor: null })(),
    })
    const user = openPage(<CustomersPage />)
    const retry = await screen.findByRole('button', { name: /reintentar/i })
    fail = false
    await user.click(retry)
    expect(await screen.findByText('Lucía')).toBeTruthy()
  })

  it('sends a closed session to sign-in', async () => {
    stubCustomersApi({ '/api/v1/customers': () => new Response(null, { status: 401 }) })
    openPage(<CustomersPage />)
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('tells staff without customers.view they have no access', async () => {
    stubCustomersApi()
    openPage(<CustomersPage />, ['orders.view'])
    expect(await screen.findByText(/no tienes acceso|sin acceso|permiso/i)).toBeTruthy()
  })
})
