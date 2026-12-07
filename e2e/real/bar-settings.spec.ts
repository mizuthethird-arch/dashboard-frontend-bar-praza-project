import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ACCOUNTS, openLogin, signInWithPassword, typePin } from './support'

async function signInAs(page: Page, email: string) {
  await openLogin(page)
  await signInWithPassword(page, email)
  await expect(page).toHaveURL(/\/(dashboard|console)$/, { timeout: 15_000 })
}

async function confirmWith(page: Page, pin: string) {
  const dialog = page.getByRole('dialog', { name: 'Confirma con tu PIN' })
  await typePin(page, pin)
  await dialog.getByRole('button', { name: 'Confirmar' }).click()
}

async function expectNoSeriousViolation(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
}

test.describe('bar settings against the real API', () => {
  test('a wrong PIN saves nothing, the right one saves and is audited', async ({ page }) => {
    const city = `Lugo ${Date.now() % 100000}`
    await signInAs(page, ACCOUNTS.owner.email)
    await page.goto('/ajustes/bar')
    await page.getByLabel('Ciudad').fill(city)
    await page.getByLabel('NIF').fill('B12345678')
    await page.getByRole('button', { name: 'Guardar' }).click()

    await confirmWith(page, '0000')
    await expect(page.getByRole('alert')).toContainText('PIN incorrecto')
    await confirmWith(page, ACCOUNTS.owner.pin)
    await expect(page.getByText('Cambios guardados.')).toBeVisible()

    await page.reload()
    await expect(page.getByLabel('Ciudad')).toHaveValue(city)
    await expect(page.getByLabel('NIF')).toHaveValue('B12345678')

    await page.goto('/ajustes/auditoria')
    const row = page.getByRole('row').filter({ hasText: 'Ciudad' }).first()
    await expect(row).toContainText('Encargado Test')
    await row.getByRole('button', { name: 'Ver cambio' }).click()
    await expect(page.getByRole('dialog')).toContainText(city)
  })

  test('the demo switch changes after the PIN and changes back', async ({ page }) => {
    await signInAs(page, ACCOUNTS.owner.email)
    await page.goto('/ajustes/pedidos')
    const demo = page.getByRole('switch', { name: 'Modo demostración' })
    const before = await demo.getAttribute('aria-checked')
    const after = before === 'true' ? 'false' : 'true'

    await demo.click()
    await confirmWith(page, ACCOUNTS.owner.pin)
    await expect(demo).toHaveAttribute('aria-checked', after)
    await demo.click()
    await confirmWith(page, ACCOUNTS.owner.pin)
    await expect(demo).toHaveAttribute('aria-checked', before ?? 'false')
  })

  for (const path of ['/ajustes/bar', '/ajustes/pedidos', '/ajustes/auditoria']) {
    test(`${path} has no serious or critical violation`, async ({ page }) => {
      await signInAs(page, ACCOUNTS.owner.email)
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await expectNoSeriousViolation(page)
    })
  }

  test('a floor member has no access to the pages or the API', async ({ page }) => {
    await signInAs(page, ACCOUNTS.floor.email)

    const statuses = await page.evaluate(async () => {
      const paths = ['venue/profile', 'venue/audit']
      const answers = await Promise.all(
        paths.map((p) => fetch(`/api/v1/${p}`, { credentials: 'include' })),
      )
      return answers.map((a) => a.status)
    })
    expect(statuses).toEqual([403, 403])

    for (const path of ['/ajustes/bar', '/ajustes/pedidos', '/ajustes/auditoria']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: 'Sin acceso' })).toBeVisible()
    }
  })
})
