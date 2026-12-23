// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { stubProcurementApi } from '../../../test/procurement-api'
import { PULPO, sentBody } from '../../../test/stock-api'
import { PricesPage } from './PricesPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the purchase prices', () => {
  const openPrices = (overrides = {}) => {
    const fetcher = stubProcurementApi(overrides)
    return { fetcher, user: openPage(<PricesPage />, ['procurement.manage']) }
  }

  it('saves the price and what the pack holds', async () => {
    const { fetcher, user } = openPrices()
    const price = await screen.findByLabelText('Precio de Pulpo cocido (€)')
    const pack = screen.getByLabelText('Contenido de Pulpo cocido (kg)')
    expect((screen.getByLabelText('Contenido de Pan (ud)') as HTMLInputElement).value).toBe('1')
    expect(screen.getByText('Sin proveedor')).toBeTruthy()
    await user.clear(price)
    await user.type(price, '60')
    await user.clear(pack)
    await user.type(pack, '5')
    await user.click(screen.getByRole('button', { name: 'Guardar precio de Pulpo cocido' }))
    expect(await screen.findByText(/Precio de Pulpo cocido guardado/)).toBeTruthy()
    expect(sentBody(fetcher, 'PUT', `/api/v1/supplier-prices/${PULPO.id}`)).toEqual({
      price_cents: 6000,
      pack_quantity_milli: 5_000_000,
    })
  })

  it('refuses an empty price and an empty pack', async () => {
    const { user } = openPrices()
    await user.click(await screen.findByRole('button', { name: 'Guardar precio de Pan' }))
    expect(await screen.findByText('Revisa el precio y el contenido de Pan.')).toBeTruthy()
    const pack = screen.getByLabelText('Contenido de Pulpo cocido (kg)')
    await user.clear(pack)
    await user.type(pack, '0')
    await user.click(screen.getByRole('button', { name: 'Guardar precio de Pulpo cocido' }))
    expect(await screen.findByText(/Revisa el precio y el contenido de Pulpo cocido/)).toBeTruthy()
  })

  it('says when the stock is empty', async () => {
    openPrices({ 'GET /api/v1/supplier-prices': json({ items: [] }) })
    expect(await screen.findByText('Todavía no hay artículos en el stock.')).toBeTruthy()
  })
})
