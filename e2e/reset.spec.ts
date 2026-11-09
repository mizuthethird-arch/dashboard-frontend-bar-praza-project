import { expect, test, type Page, type Route } from '@playwright/test'

const FORGOT = '**/api/v1/staff/auth/password/forgot'
const RESET = '**/api/v1/staff/auth/password/reset'
const LOGIN = '**/api/v1/staff/auth/login'
const ME = '**/api/v1/staff/auth/me'
const DEVICE = '**/api/v1/staff/auth/device'
const CONFIRMATION =
  'Si el email pertenece al equipo, te hemos enviado un enlace para crear una contraseña nueva.'
const NEW_PASSWORD = 'una-clave-nueva-1'

type Api = { signedIn: boolean; deviceRemembered: boolean; password: string }

// One API for the test: the reset answers as told, a login checks the password it was given.
async function mockApi(
  page: Page,
  reset: (route: Route) => unknown = (route) => route.fulfill({ status: 204 }),
) {
  const api: Api = { signedIn: false, deviceRemembered: true, password: '' }
  await page.route(FORGOT, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 202 }) : route.fallback(),
  )
  await page.route(RESET, (route) => reset(route))
  await page.route(LOGIN, (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const body = JSON.parse(route.request().postData() ?? '{}') as { password?: string }
    if (body.password !== api.password) return route.fulfill({ status: 401, body: '{}' })
    api.signedIn = true
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
        staff: { id: 's1', venueId: 'v1', role: 'owner' },
      }),
    })
  })
  await page.route(ME, (route) =>
    route.fulfill({
      status: api.signedIn ? 200 : 401,
      contentType: 'application/json',
      body: '{}',
    }),
  )
  await page.route(DEVICE, (route) =>
    api.deviceRemembered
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
  return api
}

async function openForgot(page: Page) {
  await page.goto('/api/v1/staff/auth/login')
  await page.getByRole('button', { name: 'Continuar con correo' }).click()
  await page.getByRole('button', { name: '¿Olvidaste la contraseña?' }).click()
  await expect(page.getByRole('heading', { name: 'Restablecer contraseña' })).toBeVisible()
}

test.describe('forgot password', () => {
  test('any email shows the same confirmation', async ({ page }) => {
    const api = await mockApi(page)
    api.deviceRemembered = false
    await openForgot(page)
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByRole('button', { name: 'Enviar enlace' }).click()

    await expect(page.getByText(CONFIRMATION)).toBeVisible()
  })
})

test.describe('reset password', () => {
  test('the token leaves the address before the request is sent', async ({ page }) => {
    let addressDuringRequest = 'not-sent'
    await mockApi(page, (route) => {
      addressDuringRequest = new URL(page.url()).hash
      return route.fulfill({ status: 204 })
    })
    await page.goto('/auth/reset#token=abc123')
    await page.getByLabel('Nueva contraseña', { exact: true }).fill(NEW_PASSWORD)
    await page.getByLabel('Repite la contraseña').fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()

    await expect(page.getByRole('heading', { name: 'Contraseña cambiada' })).toBeVisible()
    expect(addressDuringRequest).toBe('')
  })

  test('after a reset the sign-in skips the PIN, and the new password works', async ({ page }) => {
    const api = await mockApi(page)
    api.password = NEW_PASSWORD
    api.deviceRemembered = true
    await page.goto('/auth/reset#token=abc123')
    await page.getByLabel('Nueva contraseña', { exact: true }).fill(NEW_PASSWORD)
    await page.getByLabel('Repite la contraseña').fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()

    await expect(page).toHaveURL(/\/api\/v1\/staff\/auth\/login$/, { timeout: 10_000 })
    await expect(page.getByRole('heading', { name: 'Bienvenido de nuevo' })).toHaveCount(0)
    await expect(page.getByLabel('Correo electrónico')).toBeVisible()
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByLabel('Contraseña', { exact: true }).fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 })
  })

  test('a weak password shows its reasons under the field', async ({ page }) => {
    await mockApi(page, (route) =>
      route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'weak_password', reasons: ['no_digit'] } }),
      }),
    )
    await page.goto('/auth/reset#token=abc123')
    await page.getByLabel('Nueva contraseña', { exact: true }).fill('solo-letras-aqui')
    await page.getByLabel('Repite la contraseña').fill('solo-letras-aqui')
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()

    await expect(page.getByText('Incluye al menos un número.')).toBeVisible()
  })

  test('an expired link says so, with a button for a new one', async ({ page }) => {
    await mockApi(page, (route) => route.fulfill({ status: 410, body: '{}' }))
    await page.goto('/auth/reset#token=abc123')
    await page.getByLabel('Nueva contraseña', { exact: true }).fill(NEW_PASSWORD)
    await page.getByLabel('Repite la contraseña').fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()

    await expect(
      page.getByRole('heading', { name: 'Este enlace ha caducado o ya se usó.' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Pedir un enlace nuevo' }).click()
    await expect(page.getByRole('heading', { name: 'Restablecer contraseña' })).toBeVisible()
  })

  test('a double click sends one request', async ({ page }) => {
    let requests = 0
    await mockApi(page, async (route) => {
      requests += 1
      await new Promise((resolve) => setTimeout(resolve, 800))
      return route.fulfill({ status: 204 })
    })
    await page.goto('/auth/reset#token=abc123')
    await page.getByLabel('Nueva contraseña', { exact: true }).fill(NEW_PASSWORD)
    await page.getByLabel('Repite la contraseña').fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'Guardar contraseña' }).dblclick()

    await expect(page.getByRole('heading', { name: 'Contraseña cambiada' })).toBeVisible()
    expect(requests).toBe(1)
  })
})
