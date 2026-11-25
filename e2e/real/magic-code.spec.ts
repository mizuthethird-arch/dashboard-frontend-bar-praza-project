import { expect, test } from '@playwright/test'
import { clearMailbox, readSignInCode } from '../helpers/mailpit'
import { ACCOUNTS, expectOnlyCsrfReadable, expectViewAtRest, openLogin, typeCode } from './support'

test.describe('sign-in code against the real API', () => {
  test('the code from the mail signs the kitchen in', async ({ page }) => {
    await clearMailbox()
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
    await expectViewAtRest(page, 'magic')
    await page.getByLabel('Correo electrónico').fill(ACCOUNTS.kitchen.email)
    await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()

    await expectViewAtRest(page, 'sent')
    const code = await readSignInCode(ACCOUNTS.kitchen.email)
    expect(code).toMatch(/^\d{6}$/)

    await typeCode(page, code)
    await expect(page).toHaveURL(ACCOUNTS.kitchen.home, { timeout: 15_000 })
    await expectOnlyCsrfReadable(page)
  })
})
