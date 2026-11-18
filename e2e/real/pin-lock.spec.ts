import { expect, test } from '@playwright/test'
import { ACCOUNTS, leaveRememberedDevice, typePin } from './support'

const PIN_API = '**/api/v1/staff/auth/pin'
const WRONG_PIN = '9999'

test.describe('PIN lock against the real API', () => {
  test('the fifth wrong PIN answers 423 locked with locked_until, and the PIN screen shows the lock', async ({
    page,
  }) => {
    await leaveRememberedDevice(page, ACCOUNTS.kitchen.email)

    for (const left of [4, 3, 2, 1]) {
      await typePin(page, WRONG_PIN)
      const attemptsLeft = left === 1 ? 'Te queda 1 intento.' : `Te quedan ${left} intentos.`
      await expect(page.getByText(`PIN incorrecto. ${attemptsLeft}`)).toBeVisible()
    }
    const fifth = page.waitForResponse(PIN_API)
    await typePin(page, WRONG_PIN)

    const response = await fifth
    expect(response.status()).toBe(423)
    const { error } = (await response.json()) as { error: { code: string; locked_until: string } }
    expect(error.code).toBe('locked')
    expect(new Date(error.locked_until).getTime()).toBeGreaterThan(Date.now())

    const lock = page.getByRole('alert')
    await expect(lock.getByText('Acceso bloqueado · código 423')).toBeVisible()
    await expect(lock.getByText(/Podrás volver a intentarlo a las \d{2}:\d{2}/)).toBeVisible()
    await expect(lock.getByRole('button', { name: '¿Olvidaste tu PIN?' })).toBeVisible()
  })
})
