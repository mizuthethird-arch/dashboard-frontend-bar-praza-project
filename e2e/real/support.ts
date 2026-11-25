import { expect, type Page } from '@playwright/test'

const DASHBOARD = /\/dashboard$/
const CONSOLE = /\/console$/

/**
 * The development accounts the backend seed creates, one per role. `home` is where the code and
 * the PIN land them; the password sign-in lands every role on the dashboard.
 */
export const ACCOUNTS = {
  owner: { email: 'encargado@example.com', pin: '4321', home: DASHBOARD },
  floor: { email: 'sala@example.com', pin: '2468', home: CONSOLE },
  kitchen: { email: 'cocina@example.com', pin: '1357', home: CONSOLE },
}

export const PASSWORD_HOME = DASHBOARD

/** The password of every development account. */
export const DEV_PASSWORD = 'Str0ng!Pass#1'

export const LOGIN_PATH = '/login'

export async function openLogin(page: Page) {
  await page.goto(LOGIN_PATH)
  await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
  // The page asks the API for the session and the remembered device first, and redraws when
  // the answers arrive: wait for them, so a typed value is not lost to the redraw.
  await page.waitForLoadState('networkidle')
}

/** Signs in with the password, on a login page that shows no remembered device. */
export async function signInWithPassword(
  page: Page,
  email: string,
  password = DEV_PASSWORD,
  options: { rememberDevice?: boolean } = {},
) {
  await page.getByRole('button', { name: 'Continuar con correo' }).click()
  await signInOnEmailForm(page, email, password, options)
}

/** Signs in on the email form, which the login page opens on by itself after a password reset. */
export async function signInOnEmailForm(
  page: Page,
  email: string,
  password = DEV_PASSWORD,
  { rememberDevice = false } = {},
) {
  await expectViewAtRest(page, 'email')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(password)
  const remember = page.getByLabel('Recordar este dispositivo')
  if ((await remember.isChecked()) !== rememberDevice) await remember.setChecked(rememberDevice)
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
}

/** The cookie name without the __Host- prefix the platform adds over HTTPS. */
export function baseCookieName(name: string): string {
  return name.replace(/^__Host-/, '')
}

/** The names of the cookies a script on the page can read. */
export async function readableCookieNames(page: Page): Promise<string[]> {
  const header = await page.evaluate(() => document.cookie)
  return header
    .split('; ')
    .filter(Boolean)
    .map((pair) => baseCookieName(pair.split('=')[0]))
}

/** The session and refresh cookies are HttpOnly: bp_csrf is the only one a script can read. */
export async function expectOnlyCsrfReadable(page: Page) {
  expect(await readableCookieNames(page)).toEqual(['bp_csrf'])
}

export async function typePin(page: Page, pin: string) {
  for (const digit of pin) await page.getByRole('button', { name: digit, exact: true }).click()
}

/** Types the code one digit per box, as a visitor does. */
export async function typeCode(page: Page, code: string) {
  for (const [index, digit] of [...code].entries()) {
    await page.getByLabel(`Dígito ${index + 1} de 6`).fill(digit)
  }
}

/** Waits until the named view has finished sliding in: a value typed during the slide is lost. */
export async function expectViewAtRest(page: Page, view: string) {
  await expect(page.locator(`[data-panel="${view}"]:not([data-motion="leave"])`)).toBeVisible()
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
}

/** Asks for a password-reset link for the address, from the login page. */
export async function requestPasswordReset(page: Page, email: string) {
  await openLogin(page)
  await page.getByRole('button', { name: 'Continuar con correo' }).click()
  await page.getByRole('button', { name: '¿Olvidaste la contraseña?' }).click()
  await expect(page.getByRole('heading', { name: 'Restablecer contraseña' })).toBeVisible()
  await expectViewAtRest(page, 'reset')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByRole('button', { name: 'Enviar enlace' }).click()
}

/** Opens the link of a reset mail and saves the new password. */
export async function saveNewPassword(page: Page, link: string, password: string) {
  await page.goto(link)
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(password)
  await page.getByLabel('Repite la contraseña').fill(password)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Contraseña cambiada' })).toBeVisible()
}

/** Signs in with the password on a remembered device and signs out again: the login opens on the PIN screen. */
export async function leaveRememberedDevice(page: Page, email: string) {
  await openLogin(page)
  await signInWithPassword(page, email, undefined, { rememberDevice: true })
  await expect(page).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(new RegExp(`${LOGIN_PATH}$`), { timeout: 15_000 })
  await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'pin')
  await expectViewAtRest(page, 'pin')
}
