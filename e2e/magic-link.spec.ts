import { expect, test, type Page, type Route } from '@playwright/test'
import { meBody } from './me-body'

// The magic-link calls are answered here, as the blueprint describes them. The session is one
// flag, as in login.spec.ts: a valid verify sets it, /me and logout answer from it.
const REQUEST = '**/api/v1/staff/auth/magic-link'
const VERIFY = '**/api/v1/staff/auth/magic-link/verify'
const ME = '**/api/v1/staff/auth/me'
const LOGOUT = '**/api/v1/staff/auth/logout'
const DEVICE = '**/api/v1/staff/auth/device'
const SENT = 'Te hemos enviado un código y un enlace. Introduce el código o pulsa el enlace.'

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
})

type Answers = {
  verify?: (route: Route) => Promise<void> | void
  role?: string
}

// Sets up the API for one test. Returns the flags the test can read.
async function mockApi(page: Page, { verify, role = 'kitchen' }: Answers = {}) {
  const state = { signedIn: false, deviceRemembered: false, rememberRequested: false, verifies: 0 }
  await page.route(REQUEST, (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    state.rememberRequested =
      JSON.parse(route.request().postData() ?? '{}').remember_device === true
    return route.fulfill({ status: 202 })
  })
  await page.route(VERIFY, (route) => {
    state.verifies += 1
    if (verify) return verify(route)
    state.signedIn = true
    state.deviceRemembered = state.rememberRequested
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(profile(role)),
    })
  })
  await page.route(ME, (route) =>
    route.fulfill({
      status: state.signedIn ? 200 : 401,
      contentType: 'application/json',
      body: state.signedIn ? JSON.stringify(meBody()) : '{}',
    }),
  )
  await page.route(DEVICE, (route) =>
    state.deviceRemembered && state.signedIn === false
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            device: { name: 'Tablet barra · consola' },
            staff: { initials: 'AR', display_name: 'Ana Ruiz', email_masked: 'a***@praza.es' },
          }),
        })
      : route.fulfill({ status: 404 }),
  )
  await page.route(LOGOUT, (route) => {
    state.signedIn = false
    return route.fulfill({ status: 204 })
  })
  return state
}

async function requestLink(page: Page, email: string, remember = false) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Continuar con correo' }).click()
  await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
  await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
  await page.getByLabel('Correo electrónico').fill(email)
  if (remember) await page.getByRole('checkbox', { name: 'Recordar este dispositivo' }).check()
  await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()
  await expect(page.getByText(SENT)).toBeVisible()
}

test.describe('magic link: the request', () => {
  test('a known and an unknown email show the same message', async ({ page }) => {
    await mockApi(page)
    await requestLink(page, 'ana@praza.es')
    const known = await page.getByText(SENT).textContent()

    await page.goto('/login')
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
    await page.getByLabel('Correo electrónico').fill('nadie@praza.es')
    await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()

    await expect(page.getByText(SENT)).toBeVisible()
    expect(await page.getByText(SENT).textContent()).toBe(known)
  })

  test('a rate limit says to wait, and keeps the form', async ({ page }) => {
    await page.route(REQUEST, (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 429 }) : route.fallback(),
    )
    await page.goto('/login')
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()

    await expect(page.getByText('Demasiados intentos. Espera unos minutos.')).toBeVisible()
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
  })
})

test.describe('magic link: the route', () => {
  test('the token leaves the address before the check finishes', async ({ page }) => {
    let release!: () => void
    const released = new Promise<void>((resolve) => (release = resolve))
    const state = await mockApi(page, {
      verify: async (route) => {
        await released
        state.signedIn = true
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(profile('kitchen')),
        })
      },
    })

    await page.goto('/auth/magic#token=abc123')

    await expect(page.getByRole('status')).toHaveText('Entrando…')
    expect(new URL(page.url()).hash).toBe('')
    expect(page.url()).not.toContain('abc123')
    release()
    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('a valid link lands on the role home, and a reload keeps the session', async ({ page }) => {
    await mockApi(page, { role: 'kitchen' })

    await page.goto('/auth/magic#token=abc123')
    await expect(page).toHaveURL(/\/dashboard$/)
    await page.reload()

    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('an owner lands on the dashboard', async ({ page }) => {
    await mockApi(page, { role: 'owner' })

    await page.goto('/auth/magic#token=abc123')

    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('an expired or used link says so, with a button for a new one', async ({ page }) => {
    await mockApi(page, {
      verify: (route) =>
        route.fulfill({ status: 410, contentType: 'application/json', body: '{}' }),
    })

    await page.goto('/auth/magic#token=abc123')

    await expect(
      page.getByRole('heading', { level: 1, name: 'Este enlace ha caducado o ya se usó.' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Pedir un enlace nuevo' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('an invalid link says so, with a button back to the sign-in', async ({ page }) => {
    await mockApi(page, {
      verify: (route) =>
        route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }),
    })

    await page.goto('/auth/magic#token=abc123')

    await expect(page.getByRole('heading', { level: 1, name: 'Enlace no válido.' })).toBeVisible()
    await page.getByRole('button', { name: 'Volver al inicio de sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('with "Recordar este dispositivo" ticked, the PIN screen appears after logout', async ({
    page,
  }) => {
    await mockApi(page, { role: 'owner' })
    await requestLink(page, 'ana@praza.es', true)
    await page.goto('/auth/magic#token=abc123')
    await expect(page).toHaveURL(/\/dashboard$/)

    await page.getByRole('button', { name: 'Cerrar sesión' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Bienvenido de nuevo' })).toBeVisible()
  })

  test('the token is never stored in the browser, nor in the service-worker caches', async ({
    page,
  }) => {
    await mockApi(page, { role: 'kitchen' })
    await page.goto('/auth/magic#token=abc123')
    await expect(page).toHaveURL(/\/dashboard$/)

    const stored = await page.evaluate(async () => {
      const databases = indexedDB.databases ? await indexedDB.databases() : []
      const cacheNames = 'caches' in window ? await caches.keys() : []
      return {
        local: Object.entries(localStorage),
        session: sessionStorage.length,
        databases: databases.length,
        caches: cacheNames.length,
        token: JSON.stringify({ ...localStorage, ...sessionStorage }).includes('abc123'),
      }
    })
    // After the sign-in only the time of the last use is kept, digits and nothing else.
    const local = [['bp-last-use', expect.stringMatching(/^\d+$/)]]
    expect(stored).toEqual({ local, session: 0, databases: 0, caches: 0, token: false })
  })
})
