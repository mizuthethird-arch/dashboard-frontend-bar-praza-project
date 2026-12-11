// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'
import { TakeOrderPage } from './TakeOrderPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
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
