import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { meBody } from './me-body'

// The magic-link calls, answered for the whole browser context so that two tabs share one API.
const REQUEST = '**/api/v1/staff/auth/magic-link'
const VERIFY = '**/api/v1/staff/auth/magic-link/verify'
const ME = '**/api/v1/staff/auth/me'
const LOGOUT = '**/api/v1/staff/auth/logout'
const SENT = 'Te hemos enviado un código y un enlace. Introduce el código o pulsa el enlace.'

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
})

type Api = { signedIn: boolean; verifyAnswer?: (route: Route, body: { code?: string }) => unknown }

// One API for the context: a successful verify (by code or link) sets the session flag.
async function mockApi(context: BrowserContext, role = 'kitchen') {
  const api: Api = { signedIn: false }
  await context.route(REQUEST, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 202 }) : route.fallback(),
  )
  await context.route(VERIFY, (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { code?: string }
    if (api.verifyAnswer) return api.verifyAnswer(route, body) as Promise<void>
    api.signedIn = true
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(profile(role)),
    })
  })
  await context.route(ME, (route) =>
    route.fulfill({
      status: api.signedIn ? 200 : 401,
      contentType: 'application/json',
      body: api.signedIn ? JSON.stringify(meBody(role)) : '{}',
    }),
  )
  await context.route(LOGOUT, (route) => {
    api.signedIn = false
    return route.fulfill({ status: 204 })
  })
  return api
}

// Types the code one digit per box, as a visitor does.
async function typeCode(page: Page, code: string) {
  for (const [index, digit] of [...code].entries()) {
    await page.getByLabel(`Dígito ${index + 1} de 6`).fill(digit)
  }
}

async function requestCode(page: import('@playwright/test').Page, email: string) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Continuar con correo' }).click()
  await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
  await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()
  await expect(page.getByText(SENT)).toBeVisible()
}

test.describe('magic code', () => {
  test('the code logs in within the same tab and lands on the role home', async ({ page }) => {
    await mockApi(page.context(), 'kitchen')
    await requestCode(page, 'ana@praza.es')

    await typeCode(page, '123456')

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
  })

  test('a wrong code shows the attempts left, and the fifth one ends the code', async ({
    page,
  }) => {
    const api = await mockApi(page.context())
    let wrong = 0
    api.verifyAnswer = (route) => {
      wrong += 1
      const attemptsLeft = Math.max(0, 5 - wrong)
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'invalid_code', attempts_left: attemptsLeft } }),
      })
    }
    await requestCode(page, 'ana@praza.es')

    await typeCode(page, '000000')
    await expect(page.getByText('Código incorrecto. Te quedan 4 intentos.')).toBeVisible()

    for (let i = 0; i < 4; i += 1) {
      await typeCode(page, '000000')
      await page.waitForTimeout(50)
    }
    await expect(
      page.getByRole('heading', { level: 1, name: 'El código ha caducado.' }),
    ).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: 'Pedir un código nuevo' })).toBeVisible()
  })

  test('a link opened in a second tab makes the waiting tab go to the dashboard', async ({
    page,
  }) => {
    const context = page.context()
    await mockApi(context, 'owner')

    // The waiting tab: the login page, which listens for the sign-in.
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()

    // The link, in a second tab.
    const link = await context.newPage()
    await link.goto('/auth/magic#token=abc123')

    await expect(
      link.getByRole('heading', {
        level: 1,
        name: 'Sesión iniciada. Ya puedes cerrar esta pestaña.',
      }),
    ).toBeVisible({ timeout: 10_000 })
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
  })

  test('nothing the visitor typed or opened is stored in the browser', async ({ page }) => {
    await mockApi(page.context(), 'kitchen')
    await page.goto('/auth/magic#token=abc123')
    await expect(page).toHaveURL(/\/dashboard$/)

    const stored = await page.evaluate(async () => {
      const databases = indexedDB.databases ? await indexedDB.databases() : []
      const cacheNames = 'caches' in window ? await caches.keys() : []
      const everything = JSON.stringify({ ...localStorage, ...sessionStorage })
      return {
        local: Object.entries(localStorage),
        session: sessionStorage.length,
        databases: databases.length,
        caches: cacheNames.length,
        leak: everything.includes('abc123') || everything.includes('123456'),
      }
    })
    // After the sign-in only the time of the last use is kept, digits and nothing else.
    const local = [['bp-last-use', expect.stringMatching(/^\d+$/)]]
    expect(stored).toEqual({ local, session: 0, databases: 0, caches: 0, leak: false })
  })
})
