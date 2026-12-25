import { expect, test, type Locator, type Page } from '@playwright/test'
import { meBody } from './me-body'

const PHONE = { width: 390, height: 844 }
const PERMISSIONS = ['orders.view', 'console.status']
const MIN_TOUCH = 44
const MAX_CONSOLE_HEADER = 200
const MIN_ANNOUNCEMENT_TEXT = 190
const MIN_CHECKBOX = 20
const BOARD = { preparing: ['42', '43', '44', '45'], ready: ['39', '141'] }
const STATIONS = {
  stations: [
    { id: 'kitchen', name: 'Cocina', kind: 'kitchen' },
    { id: 'bar', name: 'Barra', kind: 'bar' },
  ],
  routes: [],
}

test.use({ viewport: PHONE, reducedMotion: 'reduce' })

/** Opens a page as the owner. The live stream stays open; a call without an answer gets a 404. */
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
  await page.route('**/api/v1/console/stream', () => {})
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

const pageHeader = (page: Page) =>
  page.locator('header').filter({ has: page.getByRole('heading', { level: 1 }) })

const themeButton = (scope: Locator) => scope.getByRole('button', { name: /^Activar modo/ })

async function expectTouchable(target: Locator) {
  await expect(target).toBeVisible()
  expect((await boxOf(target)).height).toBeGreaterThanOrEqual(MIN_TOUCH)
}

async function expectNoHiddenWidth(target: Locator) {
  const hidden = await target.evaluate((element) => element.scrollWidth - element.clientWidth)
  expect(hidden).toBeLessThanOrEqual(0)
}

async function expectNumbersInside(section: Locator, numbers: string[]) {
  const outer = await boxOf(section)
  for (const number of numbers) {
    const box = await boxOf(section.getByText(`#${number}`, { exact: true }))
    expect(box.x).toBeGreaterThanOrEqual(Math.max(0, outer.x))
    expect(box.x + box.width).toBeLessThanOrEqual(Math.min(PHONE.width, outer.x + outer.width))
    expect(box.y).toBeGreaterThanOrEqual(outer.y)
    expect(box.y + box.height).toBeLessThanOrEqual(outer.y + outer.height)
  }
  await expectNoHiddenWidth(section.getByRole('list'))
}

test('the TV board shows every number whole on a phone', async ({ page }) => {
  await openPage(page, '/display', [], {
    '**/api/v1/devices/heartbeat': {},
    '**/api/v1/display/ready': BOARD,
  })
  const preparing = page.getByRole('region', { name: 'En preparación' })
  const ready = page.getByRole('region', { name: 'Listo · pasa a por él' })
  await expect(preparing.getByRole('listitem')).toHaveText(['#42', '#43', '#44', '#45'])
  await expect(ready.getByRole('listitem')).toHaveText(['#39', '#141'])

  await expectNumbersInside(preparing, BOARD.preparing)
  await expectNumbersInside(ready, BOARD.ready)
  await expectNoHiddenWidth(page.locator('main'))

  const above = await boxOf(preparing)
  expect((await boxOf(ready)).y).toBeGreaterThanOrEqual(above.y + above.height)
})

test('the kitchen holds the theme button in its page header', async ({ page }) => {
  await openPage(page, '/cocina', PERMISSIONS, {
    '**/api/v1/stations': STATIONS,
    '**/api/v1/stations/*/queue': { tickets: [], recent: [] },
  })
  await expect(page.getByRole('button', { name: /^Barra/ })).toBeVisible()

  await expectTouchable(themeButton(pageHeader(page)))
})

test('the console header is short and keeps its controls', async ({ page }) => {
  await openPage(page, '/console', PERMISSIONS, {
    '**/api/v1/console/orders': {
      business_date: '2026-12-25',
      new: [],
      preparing: [],
      ready: [],
    },
    '**/api/v1/alert-rules': { rules: [], quiet_hours: null },
    '**/api/v1/shifts/current': { shift: null },
    '**/api/v1/staff/orders': { tickets: [] },
  })
  await expect(page.getByRole('region', { name: 'Nuevos' })).toBeVisible()

  const header = pageHeader(page)
  await expectTouchable(header.getByRole('link', { name: 'Cambiar de persona' }))
  await expectTouchable(header.getByRole('button', { name: /^(Sonido activo|Activar sonido)$/ }))
  await expectTouchable(themeButton(header))
  expect((await boxOf(header)).height).toBeLessThanOrEqual(MAX_CONSOLE_HEADER)
})

test('an announcement keeps room for its text on a phone', async ({ page }) => {
  const announcement = {
    id: 'announcement-1',
    text_es: 'Hoy partido del Celta en la tele',
    text_gl: 'Hoxe partido do Celta na tele',
    active: true,
    ends_at: null,
    updated_by: 'Ana Ruiz',
    updated_at: '2026-12-25T10:00:00.000Z',
  }
  await openPage(page, '/contenido/anuncios', ['content.manage'], {
    '**/api/v1/content/announcements': { items: [announcement] },
    '**/api/v1/content/announcements?archived=true': { items: [] },
  })

  const text = page.getByRole('paragraph').filter({ hasText: announcement.text_es })
  await expect(text).toBeVisible()
  expect((await boxOf(text)).width).toBeGreaterThanOrEqual(MIN_ANNOUNCEMENT_TEXT)

  const archive = page.getByRole('button', { name: `Archivar: ${announcement.text_es}` })
  await expectTouchable(archive)
  const button = await boxOf(archive)
  expect(button.x).toBeGreaterThanOrEqual(0)
  expect(button.x + button.width).toBeLessThanOrEqual(PHONE.width)

  const checkbox = await boxOf(page.getByRole('checkbox', { name: 'Mostrar ya en la web' }))
  expect(checkbox.width).toBeGreaterThanOrEqual(MIN_CHECKBOX)
  expect(checkbox.height).toBeGreaterThanOrEqual(MIN_CHECKBOX)
})
