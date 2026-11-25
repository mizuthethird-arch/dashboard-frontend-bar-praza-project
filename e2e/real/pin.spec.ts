import { expect, test } from '@playwright/test'
import { ACCOUNTS, expectOnlyCsrfReadable, leaveRememberedDevice, typePin } from './support'

test.describe('PIN against the real API', () => {
  test('a remembered device opens on the PIN screen and the PIN signs the owner in', async ({
    page,
  }) => {
    await leaveRememberedDevice(page, ACCOUNTS.owner.email)

    await typePin(page, ACCOUNTS.owner.pin)

    await expect(page).toHaveURL(ACCOUNTS.owner.home, { timeout: 15_000 })
    await expectOnlyCsrfReadable(page)
  })

  test('a wrong PIN says how many tries are left', async ({ page }) => {
    await leaveRememberedDevice(page, ACCOUNTS.owner.email)

    await typePin(page, '9999')

    await expect(page.getByText('PIN incorrecto. Te quedan 4 intentos.')).toBeVisible()
  })
})
