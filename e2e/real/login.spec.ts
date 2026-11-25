import { expect, test } from '@playwright/test'
import {
  ACCOUNTS,
  baseCookieName,
  expectOnlyCsrfReadable,
  openLogin,
  PASSWORD_HOME,
  signInWithPassword,
  LOGIN_PATH,
} from './support'

test.describe('password login against the real API', () => {
  for (const [role, account] of Object.entries(ACCOUNTS)) {
    test(`the ${role} signs in with the password and lands on the dashboard`, async ({ page }) => {
      await openLogin(page)
      await signInWithPassword(page, account.email)
      await expect(page).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })
    })
  }

  test('only bp_csrf is readable from JavaScript, the session cookies are HttpOnly', async ({
    page,
  }) => {
    await openLogin(page)
    await signInWithPassword(page, ACCOUNTS.owner.email)
    await expect(page).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })

    await expectOnlyCsrfReadable(page)
    const cookies = await page.context().cookies()
    const byName = Object.fromEntries(
      cookies.map((cookie) => [baseCookieName(cookie.name), cookie]),
    )
    expect(byName.bp_s_at?.httpOnly).toBe(true)
    expect(byName.bp_s_rt?.httpOnly).toBe(true)
    expect(byName.bp_csrf?.httpOnly).toBe(false)
  })

  test('a wrong password keeps the visitor on the login page', async ({ page }) => {
    await openLogin(page)
    await signInWithPassword(page, ACCOUNTS.owner.email, 'una-clave-que-no-es-1')

    await expect(page.getByRole('status').or(page.getByRole('alert')).first()).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`${LOGIN_PATH}$`))
    expect(
      (await page.context().cookies()).some((cookie) => baseCookieName(cookie.name) === 'bp_s_at'),
    ).toBe(false)
  })

  test('signing out ends the session', async ({ page }) => {
    await openLogin(page)
    await signInWithPassword(page, ACCOUNTS.owner.email)
    await expect(page).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })

    await page.getByRole('button', { name: 'Cerrar sesión' }).click()

    await expect(page).toHaveURL(new RegExp(`${LOGIN_PATH}$`), { timeout: 15_000 })
    await page.goto('/dashboard')
    await expect(page).toHaveURL(new RegExp(`${LOGIN_PATH}$`))
  })
})
