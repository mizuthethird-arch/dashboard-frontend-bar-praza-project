import { expect, test } from '@playwright/test'
import {
  ACCOUNTS,
  expectOnlyCsrfReadable,
  LOGIN_PATH,
  openLogin,
  PASSWORD_HOME,
  signInWithPassword,
} from './support'

const LOGIN_URL = new RegExp(`${LOGIN_PATH}$`)

test.describe('sign-in state across tabs against the real API', () => {
  test('signing in in one tab moves the other login tab to the dashboard, signing out moves it back', async ({
    context,
  }) => {
    const first = await context.newPage()
    const second = await context.newPage()
    await openLogin(first)
    await openLogin(second)

    await signInWithPassword(first, ACCOUNTS.owner.email)
    await expect(first).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })
    // The other tab is in the background while the first is used: it catches up when shown.
    await second.bringToFront()
    await expect(second).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })
    await expectOnlyCsrfReadable(second)

    await first.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(first).toHaveURL(LOGIN_URL, { timeout: 15_000 })
    await expect(second).toHaveURL(LOGIN_URL, { timeout: 15_000 })
  })
})
