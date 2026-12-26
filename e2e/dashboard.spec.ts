import { expect, test, type Page } from '@playwright/test'
import { meBody } from './me-body'
import { ALL_PERMISSIONS } from '../src/features/dashboard/api/permissions'

const ME_API = '**/api/v1/staff/auth/me'
const WIDTHS = [320, 390, 768, 1280, 1440]

test.beforeEach(async ({ page }) => {
  await page.route(ME_API, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(meBody('owner', 'Ana Ruiz', ['stock.manage'])),
    }),
  )
})

async function openDashboard(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeVisible()
  await expect(page.getByText('71,50 €')).toBeVisible()
}

async function sidewaysOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
}

for (const width of WIDTHS) {
  test(`the dashboard fits ${width} px with no sideways scroll, and is captured`, async ({
    page,
  }) => {
    await openDashboard(page, width)

    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/dashboard-${width}.png`, fullPage: true })
  })
}

const SIDEBAR_HEIGHTS = [660, 720, 768, 900, 1000, 1080, 1200, 1300]

for (const height of SIDEBAR_HEIGHTS) {
  test(`the sidebar never overflows its frame on a ${height} px tall desktop`, async ({ page }) => {
    await page.route(ME_API, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(meBody('owner', 'Ana Ruiz', [...ALL_PERMISSIONS])),
      }),
    )
    await page.setViewportSize({ width: 1366, height })
    await page.goto('/dashboard')
    const sidebar = page.getByRole('complementary')
    await expect(sidebar.getByRole('link', { name: 'Anuncios' })).toBeVisible()

    const overflow = await sidebar.evaluate((aside) => aside.scrollHeight - aside.clientHeight)

    expect(overflow).toBeLessThanOrEqual(0)
    await expect(sidebar.getByRole('link', { name: 'Consola en vivo' })).toBeInViewport()
    await expect(sidebar.getByRole('button', { name: 'Cerrar sesión' })).toBeInViewport()
  })
}

test('every sidebar item is built, so none is announced as unavailable and Stock opens its page', async ({
  page,
}) => {
  await openDashboard(page, 1440)
  expect(await page.locator('aside [aria-disabled="true"]').count()).toBe(0)

  await page.getByRole('link', { name: 'Stock' }).click()

  await expect(page).toHaveURL(/\/stock$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Stock' })).toBeVisible()
})

test('pausing orders changes the badge and the button, and resuming restores them', async ({
  page,
}) => {
  await openDashboard(page, 1440)

  await page.getByRole('button', { name: 'Pausar pedidos' }).click()
  await page
    .getByRole('dialog', { name: 'Pausar pedidos' })
    .getByRole('button', { name: '15 min' })
    .click()

  await expect(page.locator('main').getByText(/PEDIDOS PAUSADOS · hasta/)).toBeVisible()
  await page.getByRole('button', { name: 'Reanudar pedidos' }).click()

  await expect(page.locator('main').getByText('PEDIDOS ABIERTOS')).toBeVisible()
})

test('the phone layout keeps the pause control whole and full width at the bottom', async ({
  page,
}) => {
  await openDashboard(page, 390)

  const control = page.getByRole('button', { name: 'Pausar pedidos' })
  await expect(control).toHaveCount(1)
  const box = await control.boundingBox()
  const viewport = page.viewportSize()
  expect(box && viewport && box.width >= viewport.width - 40).toBe(true)
})

test('the backdrop of a page dialog covers the whole window, the menu included', async ({
  page,
}) => {
  await openDashboard(page, 1280)
  await page.setViewportSize({ width: 1280, height: 800 })
  // The visitor has arrived: the enter motion of the page is over.
  await page
    .locator('[data-motion="enter"]')
    .evaluateAll((elements) =>
      Promise.all(elements.flatMap((el) => el.getAnimations().map((motion) => motion.finished))),
    )

  await page.getByRole('button', { name: 'Pausar pedidos' }).click()
  await expect(page.getByRole('dialog', { name: 'Pausar pedidos' })).toBeVisible()

  const backdrop = page.locator('[data-motion="backdrop"]')
  expect(await backdrop.boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 800 })
  const menu = await page.getByRole('complementary').boundingBox()
  if (!menu) throw new Error('The menu is not drawn')
  const covered = await backdrop.evaluate(
    (element, [x, y]) => element.contains(document.elementFromPoint(x, y)),
    [menu.x + menu.width / 2, menu.y + menu.height / 2],
  )
  expect(covered, 'the backdrop lies over the menu').toBe(true)
})
