// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { CARTA_ROUTE } from '../features/auth/routes'
import { createDashboardApi } from '../features/dashboard/api/client'
import { DashboardServices } from '../features/dashboard/api/services'
import { CatalogRoute } from './CatalogRoute'

vi.mock('../features/catalog/carta-api', () => ({
  loadCarta: vi.fn().mockResolvedValue({ categories: [], items: [] }),
  loadTodayPicks: vi.fn().mockResolvedValue({ plato_del_dia: null, specials: [] }),
  loadDishForm: vi.fn(),
  saveCategoryOrder: vi.fn(),
  saveDailyPicks: vi.fn(),
  saveDish: vi.fn(),
  setAvailability: vi.fn(),
}))

afterEach(cleanup)

const renderRoute = () => {
  const services = { api: createDashboardApi('mock'), connect: () => () => {} }
  const router = createMemoryRouter(
    [
      {
        path: CARTA_ROUTE,
        element: (
          <DashboardServices.Provider value={services}>
            <CatalogRoute />
          </DashboardServices.Provider>
        ),
      },
    ],
    { initialEntries: [CARTA_ROUTE] },
  )
  render(<RouterProvider router={router} />)
}

describe('the carta route', () => {
  it('draws the carta inside the dashboard frame, with Carta y productos as the current page', async () => {
    renderRoute()
    expect(await screen.findByRole('heading', { level: 1, name: 'Carta y productos' })).toBeTruthy()
    const current = screen.getAllByText('Carta y productos').find((node) => node.closest('a'))
    expect(current?.closest('a')?.getAttribute('aria-current')).toBe('page')
  })

  it('pads the content like every other dashboard page', async () => {
    renderRoute()
    const title = await screen.findByRole('heading', { level: 1, name: 'Carta y productos' })
    expect(title.closest('main')?.className).toContain('md:px-8')
  })
})
