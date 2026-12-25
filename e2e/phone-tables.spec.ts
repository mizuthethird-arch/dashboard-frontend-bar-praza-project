import { expect, test, type Page } from '@playwright/test'
import { meBody } from './me-body'

const ORDER = {
  id: '5d0c7a52-3f7e-4b0e-9a55-0c8f6a1b2c3d',
  number: '45',
  channel: 'app',
  status: 'new',
  customer_name: 'María del Carmen Fernández-Villaverde Rodríguez de la Praza',
  total_cents: 12450,
  pickup_at: '2026-12-24T20:30:00.000Z',
  placed_at: '2026-12-24T19:45:00.000Z',
  items_count: 9,
  items_summary:
    '3× Pulpo á feira con cachelos, 2× Tortilla de Betanzos, 4× Croquetas de jamón ibérico',
}

async function openOrders(page: Page, width: number, height: number) {
  await page.route('**/api/v1/staff/auth/me', (route) =>
    route.fulfill({ json: meBody('owner', 'Ana Ruiz', ['orders.view']) }),
  )
  await page.route(/\/api\/v1\/orders\?/, (route) =>
    route.fulfill({ json: { data: [ORDER], next_cursor: null } }),
  )
  await page.setViewportSize({ width, height })
  await page.goto('/pedidos')
  await expect(page.getByRole('button', { name: 'Ver pedido 45' })).toBeVisible()
}

test('an order is a card that fits the phone, with its labels and its button in sight', async ({
  page,
}) => {
  await openOrders(page, 390, 844)

  const box = await page.getByRole('button', { name: 'Ver pedido 45' }).boundingBox()
  expect(box).not.toBeNull()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(390)

  const label = await page
    .locator('table[data-phone-cards] tbody td:nth-child(3)')
    .evaluate((cell) => getComputedStyle(cell, '::before').content)
  expect(label).toBe('"Recogida"')

  const hidden = await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth)
  expect(hidden).toBeLessThanOrEqual(0)
})

test('the orders stay a table with its headings on a desktop', async ({ page }) => {
  await openOrders(page, 1280, 800)

  await expect(page.getByRole('columnheader', { name: 'Recogida' })).toBeVisible()
})
