import { expect, test } from '@playwright/test'
import { clearMailbox, readSignInCode } from '../helpers/mailpit'
import {
  ACCOUNTS,
  expectOnlyCsrfReadable,
  expectViewAtRest,
  leaveRememberedDevice,
  typeCode,
  typePin,
} from './support'

const NEW_PIN = '7391'
const { email } = ACCOUNTS.floor

test.describe('forgot PIN against the real API', () => {
  /**
   * Leaves the floor account with the PIN of this test: the PIN policy refuses the seeded
   * one, so it cannot be put back, and no other spec signs in to the floor with its PIN.
   */
  test('the code in the mail leads to a new PIN that signs the floor in', async ({ page }) => {
    await clearMailbox()
    await leaveRememberedDevice(page, email)
    await page.getByRole('button', { name: '¿Olvidaste tu PIN?' }).click()
    await expectViewAtRest(page, 'forgot-pin')
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByRole('button', { name: 'Enviar enlace' }).click()

    await expectViewAtRest(page, 'sent')
    await typeCode(page, await readSignInCode(email))

    await expect(page.getByText('Tu enlace es válido.')).toBeVisible({ timeout: 15_000 })
    await typePin(page, NEW_PIN)
    await expect(page.getByText('Repite tu PIN para confirmarlo.')).toBeVisible()
    await typePin(page, NEW_PIN)

    await expect(page).toHaveURL(ACCOUNTS.floor.home, { timeout: 15_000 })
    await expectOnlyCsrfReadable(page)
  })
})
