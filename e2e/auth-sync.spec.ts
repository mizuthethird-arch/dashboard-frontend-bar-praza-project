import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { meBody } from './me-body'

/**
 * Two tabs of one browser context share the API's cookies, so the fake API keeps one state for
 * the whole context. Every call is answered here; nothing reaches the staff API.
 */
const API = '**/api/v1/staff/auth'
const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: {
    id: 's-1',
    venueId: 'v-1',
    role: 'encargado',
    initials: 'EN',
    display_name: 'Encargado Test',
    email_masked: 'e***@example.com',
  },
}
const DEVICE = {
  device: { name: 'Tablet barra' },
  staff: { initials: 'EN', display_name: 'Encargado Test', email_masked: 'e***@example.com' },
}

type Api = { signedIn: boolean; device: boolean; meCalls: number; refuseLogin?: boolean }

async function wireApi(context: BrowserContext, api: Api) {
  await context.route(`${API}/login`, (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    if (api.refuseLogin) {
      return route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"error":{"code":"invalid_credentials"}}',
      })
    }
    api.signedIn = true
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(SESSION),
    })
  })
  await context.route(`${API}/me`, (route) => {
    api.meCalls += 1
    return api.signedIn
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(meBody('encargado', 'Encargado Test')),
        })
      : route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: '{"error":{"code":"session_expired"}}',
        })
  })
  await context.route(`${API}/device`, (route) => {
    if (route.request().method() === 'DELETE') {
      api.device = false
      return route.fulfill({ status: 204 })
    }
    return api.device
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DEVICE),
        })
      : route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  await context.route(`${API}/logout`, (route) => {
    api.signedIn = false
    return route.fulfill({ status: 204 })
  })
  await context.route(`${API}/csrf`, (route) => route.fulfill({ status: 204 }))
}

async function newContext(browser: import('@playwright/test').Browser, api: Api) {
  const context = await browser.newContext()
  await wireApi(context, api)
  return context
}

async function openLogin(page: Page) {
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
}

async function signInWithPassword(page: Page) {
  await page.getByRole('button', { name: 'Continuar con correo' }).click()
  await page.getByLabel('Correo electrónico').fill('encargado@example.com')
  await page.getByLabel('Contraseña', { exact: true }).fill('una-clave-larga-123')
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
}

test.describe('login state across tabs', () => {
  test('a login in one tab moves the other login tab to its home, with no reload', async ({
    browser,
  }) => {
    const api: Api = { signedIn: false, device: false, meCalls: 0 }
    const context = await newContext(browser, api)
    const first = await context.newPage()
    const second = await context.newPage()
    await openLogin(first)
    await openLogin(second)
    await second.evaluate(() => {
      ;(window as unknown as { marker: string }).marker = 'kept'
    })

    await signInWithPassword(first)
    await expect(first).toHaveURL(/\/dashboard$/)
    await expect(second).toHaveURL(/\/dashboard$/, { timeout: 1000 })

    expect(await second.evaluate(() => (window as unknown as { marker?: string }).marker)).toBe(
      'kept',
    )
    await context.close()
  })

  test('a logout in one tab sends the other dashboard to the PIN screen when a device is remembered', async ({
    browser,
  }) => {
    const api: Api = { signedIn: true, device: true, meCalls: 0 }
    const context = await newContext(browser, api)
    const first = await context.newPage()
    const second = await context.newPage()
    await first.goto('/dashboard')
    await second.goto('/dashboard')
    await expect(second.getByRole('heading', { name: 'Hoy en la praza' })).toBeVisible()

    await first.getByRole('button', { name: 'Cerrar sesión' }).click()

    await expect(second.getByRole('button', { name: '¿Olvidaste tu PIN?' })).toBeVisible({
      timeout: 1000,
    })
    await context.close()
  })

  test('a logout in one tab sends the other dashboard to the email login when no device is remembered', async ({
    browser,
  }) => {
    const api: Api = { signedIn: true, device: false, meCalls: 0 }
    const context = await newContext(browser, api)
    const first = await context.newPage()
    const second = await context.newPage()
    await first.goto('/dashboard')
    await second.goto('/dashboard')

    await first.getByRole('button', { name: 'Cerrar sesión' }).click()

    await expect(second.getByRole('button', { name: 'Continuar con correo' })).toBeVisible({
      timeout: 1000,
    })
    await context.close()
  })

  test('forgetting this device in one login tab moves the other to the email login', async ({
    browser,
  }) => {
    const api: Api = { signedIn: false, device: true, meCalls: 0 }
    const context = await newContext(browser, api)
    const first = await context.newPage()
    const second = await context.newPage()
    await first.goto('/login')
    await second.goto('/login')
    await expect(second.getByRole('button', { name: '¿Olvidaste tu PIN?' })).toBeVisible()

    await first.getByRole('button', { name: 'Olvidar este dispositivo' }).click()
    await first.getByRole('button', { name: 'Olvidar dispositivo' }).click()

    await expect(second.getByRole('button', { name: 'Continuar con correo' })).toBeVisible({
      timeout: 1000,
    })
    await context.close()
  })

  test('with BroadcastChannel gone, a tab catches up when it regains focus', async ({
    browser,
  }) => {
    const api: Api = { signedIn: false, device: false, meCalls: 0 }
    const context = await browser.newContext()
    await wireApi(context, api)
    await context.addInitScript(() => {
      Object.defineProperty(window, 'BroadcastChannel', { value: undefined, configurable: true })
    })
    const first = await context.newPage()
    const second = await context.newPage()
    await openLogin(first)
    await openLogin(second)

    await signInWithPassword(first)
    await expect(first).toHaveURL(/\/dashboard$/)
    await second.evaluate(() => window.dispatchEvent(new Event('focus')))

    await expect(second).toHaveURL(/\/dashboard$/, { timeout: 1000 })
    await context.close()
  })

  test('a tab with unsaved input shows the banner and moves only when continued', async ({
    browser,
  }) => {
    const api: Api = { signedIn: false, device: false, meCalls: 0 }
    const context = await newContext(browser, api)
    const first = await context.newPage()
    const second = await context.newPage()
    await openLogin(first)
    await openLogin(second)
    await second.getByRole('button', { name: 'Continuar con correo' }).click()
    await second.getByLabel('Correo electrónico').fill('ana@praza.es')

    await signInWithPassword(first)
    await expect(second.getByRole('status')).toContainText('Sesión iniciada en otra pestaña', {
      timeout: 10_000,
    })
    await expect(second).not.toHaveURL(/\/dashboard$/)
    await expect(second.getByLabel('Correo electrónico')).toHaveValue('ana@praza.es')

    await second.getByRole('button', { name: 'Continuar', exact: true }).click()
    await expect(second).toHaveURL(/\/dashboard$/)
    await context.close()
  })

  test('a failed sign-in in one tab shows no banner in another login tab with a typed email', async ({
    browser,
  }) => {
    const api: Api = { signedIn: false, device: false, meCalls: 0, refuseLogin: true }
    const context = await newContext(browser, api)
    const first = await context.newPage()
    const second = await context.newPage()
    await openLogin(first)
    await openLogin(second)
    await second.getByRole('button', { name: 'Continuar con correo' }).click()
    await second.getByLabel('Correo electrónico').fill('ana@praza.es')

    await signInWithPassword(first)
    await expect(first.getByRole('alert')).toBeVisible({ timeout: 10_000 })

    const revalidated = second.waitForResponse((response) =>
      response.url().endsWith('/api/v1/staff/auth/device'),
    )
    await second.evaluate(() => window.dispatchEvent(new Event('focus')))
    await revalidated

    await expect(second.getByText('Sesión iniciada en otra pestaña')).toHaveCount(0)
    await expect(second).toHaveURL(/\/login$/)
    await expect(second.getByLabel('Correo electrónico')).toHaveValue('ana@praza.es')
    await context.close()
  })

  test('no token or personal data travels between tabs', async ({ browser }) => {
    const api: Api = { signedIn: false, device: false, meCalls: 0 }
    const context = await newContext(browser, api)
    await context.addInitScript(() => {
      const sent: string[] = []
      ;(window as unknown as { sent: string[] }).sent = sent
      const post = BroadcastChannel.prototype.postMessage
      BroadcastChannel.prototype.postMessage = function (message: unknown) {
        sent.push(JSON.stringify(message))
        return post.call(this, message)
      }
    })
    const first = await context.newPage()
    const second = await context.newPage()
    await openLogin(first)
    await openLogin(second)

    await signInWithPassword(first)
    await expect(first).toHaveURL(/\/dashboard$/)
    await expect(second).toHaveURL(/\/dashboard$/, { timeout: 1000 })

    const sent = await first.evaluate(() => (window as unknown as { sent: string[] }).sent)
    expect(sent.length).toBeGreaterThan(0)
    for (const message of sent) {
      expect(Object.keys(JSON.parse(message))).toEqual(['type'])
      expect(message).not.toMatch(/token|encargado@|Encargado|e\*\*\*/)
    }
    await context.close()
  })

  test('one event checks the session at most twice in the tab that hears it', async ({
    browser,
  }) => {
    const api: Api = { signedIn: false, device: false, meCalls: 0 }
    const context = await newContext(browser, api)
    const first = await context.newPage()
    const second = await context.newPage()
    await openLogin(first)
    await openLogin(second)
    const checks: string[] = []
    second.on('request', (request) => {
      const stillOnLogin = new URL(second.url()).pathname === '/login'
      if (stillOnLogin && request.url().endsWith('/auth/me')) checks.push(request.url())
    })

    await signInWithPassword(first)
    await expect(first).toHaveURL(/\/dashboard$/)
    await expect(second).toHaveURL(/\/dashboard$/, { timeout: 1000 })

    expect(checks.length).toBeLessThanOrEqual(2)
    await context.close()
  })

  for (const width of [320, 768, 1280]) {
    test(`the banner fits at ${width} px with no sideways scroll`, async ({ browser }) => {
      const api: Api = { signedIn: false, device: false, meCalls: 0 }
      const context = await newContext(browser, api)
      const first = await context.newPage()
      const second = await context.newPage()
      await second.setViewportSize({ width, height: 800 })
      await openLogin(first)
      await openLogin(second)
      await second.getByRole('button', { name: 'Continuar con correo' }).click()
      await second.getByLabel('Correo electrónico').fill('ana@praza.es')

      await signInWithPassword(first)
      const banner = second.getByRole('status')
      await expect(banner).toContainText('Sesión iniciada en otra pestaña', { timeout: 10_000 })

      const overflow = await second.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
      await second.screenshot({ path: `test-results/auth-sync-banner-${width}.png` })
      await context.close()
    })
  }
})
