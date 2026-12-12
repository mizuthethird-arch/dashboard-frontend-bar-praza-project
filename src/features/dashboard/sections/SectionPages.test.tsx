// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'
import { CONSOLE_ROUTE } from '../../auth/routes'
import { OrdersPage } from './OrdersPage'
import { StockPage } from './StockPage'
import { TakeOrderPage } from './TakeOrderPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('OrdersPage', () => {
  it('lists the day orders with the sidebar marking Pedidos', async () => {
    openPage(<OrdersPage />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Pedidos' })).toBeTruthy()
    const block = screen.getByRole('region', { name: 'Pedidos de hoy' })
    expect((await within(block).findAllByRole('row')).length).toBeGreaterThan(5)
    const current = screen.getByRole('link', { current: 'page' })
    expect(current.textContent).toContain('Pedidos')
  })

  it('links the block to the live console', async () => {
    openPage(<OrdersPage />)
    const link = await screen.findByRole('link', { name: 'Abrir consola' })
    expect(link.getAttribute('href')).toBe(CONSOLE_ROUTE)
  })

  it('shows Sin acceso to a visitor without orders.view', async () => {
    openPage(<OrdersPage />, ['stock.manage'])
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
  })
})

describe('StockPage', () => {
  it('shows the inventory block with its empty state', async () => {
    openPage(<StockPage />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Stock' })).toBeTruthy()
    const block = screen.getByRole('region', { name: 'Inventario' })
    expect(within(block).getByText('Aún no hay artículos en el inventario.')).toBeTruthy()
  })

  it('opens to a visitor with stock.adjust only', async () => {
    openPage(<StockPage />, ['stock.adjust'])
    expect(await screen.findByRole('heading', { level: 1, name: 'Stock' })).toBeTruthy()
  })

  it('shows Sin acceso to a visitor without a stock permission', async () => {
    openPage(<StockPage />, ['orders.view'])
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
  })
})

describe('TakeOrderPage', () => {
  it('shows the open tickets block with its empty state', async () => {
    openPage(<TakeOrderPage />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Tomar pedido' })).toBeTruthy()
    const block = screen.getByRole('region', { name: 'Comandas abiertas' })
    expect(within(block).getByText('No hay comandas abiertas.')).toBeTruthy()
  })

  it('shows Sin acceso to a visitor without orders.take', async () => {
    openPage(<TakeOrderPage />, ['orders.view'])
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
  })
})
