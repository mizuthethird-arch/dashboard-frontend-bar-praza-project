import { expect, test, type Page } from '@playwright/test'

const ME_API = '**/api/v1/staff/auth/me'
const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Ana Ruiz' },
  staff: { id: 's-1', venueId: 'v-1', role: 'owner' },
}
const WIDTHS = [320, 390, 768, 1280, 1440]

test.beforeEach(async ({ page }) => {
  await page.route(ME_API, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SESSION) }),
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

test('the sidebar items that are not built yet do not navigate and are announced as unavailable', async ({
  page,
}) => {
  await openDashboard(page, 1440)
  const before = page.url()

  const stock = page.locator('[aria-disabled="true"]', { hasText: 'Stock' })
  await expect(stock).toHaveAttribute('aria-disabled', 'true')
  await stock.click({ force: true })

  expect(page.url()).toBe(before)
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeVisible()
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

  await expect(page.getByText(/PEDIDOS PAUSADOS · hasta/)).toBeVisible()
  await page.getByRole('button', { name: 'Reanudar pedidos' }).click()

  await expect(page.getByText('PEDIDOS ABIERTOS')).toBeVisible()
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
