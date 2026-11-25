import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  ACCOUNTS,
  expectViewAtRest,
  leaveRememberedDevice,
  openLogin,
  PASSWORD_HOME,
  signInWithPassword,
} from './support'

const BLOCKING = ['serious', 'critical']

/** Fails on every serious or critical axe violation of the page as it is now. */
async function checkA11y(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const blocking = violations
    .filter((violation) => BLOCKING.includes(violation.impact ?? ''))
    .map((violation) => `${violation.id}: ${violation.nodes.map((n) => n.target).join(' | ')}`)
  expect(blocking).toEqual([])
}

test.describe('accessibility against the real API', () => {
  test('the login views have no serious or critical violation', async ({ page }) => {
    await openLogin(page)
    await checkA11y(page)

    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await expectViewAtRest(page, 'email')
    await checkA11y(page)

    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
    await expectViewAtRest(page, 'magic')
    await checkA11y(page)

    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: '¿Olvidaste la contraseña?' }).click()
    await expectViewAtRest(page, 'reset')
    await checkA11y(page)
  })

  test('the PIN view has no serious or critical violation', async ({ page }) => {
    await leaveRememberedDevice(page, ACCOUNTS.floor.email)
    await checkA11y(page)
  })

  for (const path of ['/auth/magic', '/auth/reset']) {
    test(`${path} has no serious or critical violation`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await checkA11y(page)
    })
  }

  for (const path of ['/dashboard', '/console', '/staff/pin/new']) {
    test(`${path} has no serious or critical violation`, async ({ page }) => {
      await openLogin(page)
      await signInWithPassword(page, ACCOUNTS.owner.email)
      await expect(page).toHaveURL(PASSWORD_HOME, { timeout: 15_000 })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await checkA11y(page)
    })
  }
})
