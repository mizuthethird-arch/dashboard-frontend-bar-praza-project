import { expect, test, type Locator, type Page } from '@playwright/test'
import { meBody } from './me-body'

const PHONE = { width: 390, height: 844 }
const FLAGS = Array.from({ length: 12 }, (_, index) => ({
  key: `demo.flag_${String(index)}`,
  enabled: false,
}))
const STOCK_ITEM = {
  id: '1f0a7c52-3f7e-4b0e-9a55-0c8f6a1b2c3d',
  name: 'Pulpo cocido',
  unit: 'g',
  on_hand_milli: 1_200_000,
  min_level_milli: 3_000_000,
  below_min: true,
  tracking: true,
  supplier_id: null,
  barcode: null,
  used_in: ['Pulpo á feira'],
  portions: [],
  archived_at: null,
  updated_at: '2026-12-10T10:00:00.000Z',
}
const DISH = {
  id: '2f0a7c52-3f7e-4b0e-9a55-0c8f6a1b2c3d',
  name: 'Pulpo á feira',
  category: 'raciones',
  prices_cents: [1600],
  allergens: [],
  allergens_confirmed: true,
  photo: null,
  is_available: true,
  badge: null,
  channel_visibility: ['app'],
}
const CARTA = {
  categories: [
    {
      id: '3f0a7c52-3f7e-4b0e-9a55-0c8f6a1b2c3d',
      slug: 'raciones',
      name: 'Raciones',
      sort: 1,
      count: 1,
    },
  ],
  items: [DISH],
}

test.use({ viewport: PHONE, reducedMotion: 'reduce' })

/** Opens a page as the owner. A call without an answer here gets a 404. */
async function openPage(
  page: Page,
  path: string,
  permissions: string[],
  answers: Record<string, unknown>,
) {
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({ status: 404, json: { error: { code: 'not_found' } } }),
  )
  await page.route('**/api/v1/staff/auth/me', (route) =>
    route.fulfill({ json: meBody('owner', 'Ana Ruiz', permissions) }),
  )
  for (const [url, body] of Object.entries(answers)) {
    await page.route(url, (route) => route.fulfill({ json: body }))
  }
  await page.goto(path)
}

async function boxOf(target: Locator) {
  const box = await target.boundingBox()
  expect(box).not.toBeNull()
  return box!
}

async function expectOneRow(page: Page, tablist: string) {
  const tabs = page.getByRole('tablist', { name: tablist, exact: true }).getByRole('tab')
  await expect(tabs).toHaveCount(5)
  const tops = await tabs.evaluateAll((all) => all.map((tab) => tab.getBoundingClientRect().top))
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(3)

  const hidden = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(hidden).toBeLessThanOrEqual(0)
}

test('the tabs of a long settings page keep their height and show the current one', async ({
  page,
}) => {
  await openPage(page, '/ajustes/funciones', ['settings.manage'], {
    '**/api/v1/feature-flags': { items: FLAGS },
    '**/api/v1/jobs': { items: [] },
  })
  await expect(page.getByText('Clave: demo.flag_11')).toBeAttached()
  const hidden = await page
    .locator('main')
    .evaluate((main) => main.scrollHeight - main.clientHeight)
  expect(hidden).toBeGreaterThan(0)

  const nav = page.getByRole('navigation', { name: 'Subsecciones' })
  expect((await boxOf(nav)).height).toBeGreaterThanOrEqual(44)

  const current = await boxOf(nav.locator('[aria-current="page"]'))
  expect(current.x).toBeGreaterThanOrEqual(0)
  expect(current.x + current.width).toBeLessThanOrEqual(PHONE.width)
})

test('the five stock tabs share one row', async ({ page }) => {
  await openPage(page, '/stock', ['stock.adjust', 'stock.manage'], {
    '**/api/v1/stock': { items: [STOCK_ITEM] },
    '**/api/v1/suppliers': { items: [] },
  })
  await expect(page.getByRole('button', { name: 'Editar Pulpo cocido' })).toBeVisible()

  await expectOneRow(page, 'Secciones de stock')
})

test('the five carta tabs share one row', async ({ page }) => {
  await openPage(page, '/dashboard/carta', ['catalog.manage'], {
    '**/api/v1/admin/products': CARTA,
    '**/api/v1/admin/daily-features': { items: [] },
  })

  await expectOneRow(page, 'Carta')
})
