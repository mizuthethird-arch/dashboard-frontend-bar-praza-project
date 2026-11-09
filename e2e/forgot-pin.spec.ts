import { expect, test, type Page } from '@playwright/test'

const DEVICE = '**/api/v1/staff/auth/device'
const ME = '**/api/v1/staff/auth/me'
const MAGIC_LINK = '**/api/v1/staff/auth/magic-link'

/** Answers a remembered device, so the sign-in opens on the PIN screen. */
async function mockDevice(page: Page) {
  await page.route(ME, (route) => route.fulfill({ status: 401, body: '{}' }))
  await page.route(DEVICE, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        device: { name: 'Tablet barra · consola' },
        staff: { initials: 'AR', display_name: 'Ana Ruiz', email_masked: 'a***@praza.es' },
      }),
    }),
  )
}

/** Records each panel or motion change from now on, in order. */
async function recordPanel(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { seen: string[] }).seen = seen
    const target = document.querySelector('[data-panel]') as Element
    new MutationObserver(() =>
      seen.push(`${target.getAttribute('data-panel')}/${target.getAttribute('data-motion')}`),
    ).observe(target, { attributes: true, attributeFilter: ['data-panel', 'data-motion'] })
  })
}

const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: string[] }).seen)

test.describe('forgot PIN view changes', () => {
  test('moving to the request slides the panel out, then in', async ({ page }) => {
    await mockDevice(page)
    await page.goto('/api/v1/staff/auth/login')
    const panel = page.locator('[data-panel]')
    await expect(panel).toHaveAttribute('data-panel', 'pin')
    await recordPanel(page)

    await page.getByRole('button', { name: '¿Olvidaste tu PIN?' }).click()

    await expect(page.getByRole('heading', { name: 'Restablecer PIN' })).toBeVisible()
    const sequence = await seen(page)
    expect(sequence).toContain('pin/leave')
    expect(sequence).toContain('forgot-pin/enter')
  })

  test('sending the request slides from the request to the code screen', async ({ page }) => {
    await mockDevice(page)
    await page.route(MAGIC_LINK, (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 202 }) : route.fallback(),
    )
    await page.goto('/api/v1/staff/auth/login')
    await page.getByRole('button', { name: '¿Olvidaste tu PIN?' }).click()
    await expect(page.getByRole('heading', { name: 'Restablecer PIN' })).toBeVisible()
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await recordPanel(page)

    await page.getByRole('button', { name: 'Enviar enlace' }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'sent')
    const sequence = await seen(page)
    expect(sequence).toContain('forgot-pin/leave')
    expect(sequence).toContain('sent/enter')
  })

  test('the locked card slides to the request too', async ({ page }) => {
    await page.route(ME, (route) => route.fulfill({ status: 401, body: '{}' }))
    await page.route(DEVICE, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          device: { name: 'Tablet barra · consola' },
          staff: { initials: 'AR', display_name: 'Ana Ruiz', email_masked: 'a***@praza.es' },
          locked_until: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      }),
    )
    await page.goto('/api/v1/staff/auth/login')
    const alert = page.getByRole('alert')
    await expect(alert.getByRole('button', { name: '¿Olvidaste tu PIN?' })).toBeVisible()
    await recordPanel(page)

    await alert.getByRole('button', { name: '¿Olvidaste tu PIN?' }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'forgot-pin')
    const sequence = await seen(page)
    expect(sequence).toContain('pin/leave')
    expect(sequence).toContain('forgot-pin/enter')
  })

  test('going back from the request slides the panel out, then in', async ({ page }) => {
    await mockDevice(page)
    await page.goto('/api/v1/staff/auth/login')
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'pin')
    await page.getByRole('button', { name: '¿Olvidaste tu PIN?' }).click()
    await expect(page.getByRole('heading', { name: 'Restablecer PIN' })).toBeVisible()
    await recordPanel(page)

    await page.getByRole('button', { name: /Volver/ }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'pin')
    const sequence = await seen(page)
    expect(sequence).toContain('forgot-pin/leave')
    expect(sequence).toContain('pin/enter')
  })
})
