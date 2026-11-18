import { expect, test } from '@playwright/test'
import { clearMailbox, readLink } from '../helpers/mailpit'
import { setPasswordThroughApi } from './api'
import {
  ACCOUNTS,
  DEV_PASSWORD,
  LOGIN_PATH,
  PASSWORD_HOME,
  requestPasswordReset,
  saveNewPassword,
  signInOnEmailForm,
} from './support'

const NEW_PASSWORD = 'Nueva-clave-larga#7'
const { email } = ACCOUNTS.floor

test.describe('password reset against the real API', () => {
  let changed = false

  // The API allows 3 reset mails per email per hour: ask for one in the test, and for one more
  // here, only when the password was changed.
  test.afterAll(async () => {
    if (changed) await setPasswordThroughApi(email, DEV_PASSWORD)
  })

  test('the link in the mail sets a new password that signs in, and the old one no longer does', async ({
    page,
  }) => {
    await clearMailbox()
    await requestPasswordReset(page, email)
    await saveNewPassword(page, await readLink(email), NEW_PASSWORD)
    changed = true
    await expect(page).toHaveURL(new RegExp(`${LOGIN_PATH}$`), { timeout: 15_000 })

    await signInOnEmailForm(page, email, DEV_PASSWORD)
    await expect(page.getByRole('status').or(page.getByRole('alert')).first()).toBeVisible()
    await expect(page).not.toHaveURL(PASSWORD_HOME)

    await signInOnEmailForm(page, email, NEW_PASSWORD)
    await expect(page).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })
  })
})
