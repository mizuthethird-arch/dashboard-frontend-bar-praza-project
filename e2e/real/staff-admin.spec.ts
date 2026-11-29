import { expect, test, type Page } from '@playwright/test'
import { ACCOUNTS, openLogin, signInWithPassword } from './support'

async function signInAs(page: Page, email: string) {
  await openLogin(page)
  await signInWithPassword(page, email)
  await expect(page).toHaveURL(/\/(dashboard|console)$/, { timeout: 15_000 })
}

test.describe('staff administration against the real API', () => {
  test('the owner sees the three seeded people on the team page', async ({ page }) => {
    await signInAs(page, ACCOUNTS.owner.email)

    await page.goto('/ajustes/equipo')

    await expect(page.getByRole('table').getByText('Cocina Test')).toBeVisible()
    await expect(page.getByRole('table').getByText('Encargado Test')).toBeVisible()
    await expect(page.getByRole('table').getByText('Sala Test')).toBeVisible()
  })

  test('the roles page marks the owner-only permissions as locked', async ({ page }) => {
    await signInAs(page, ACCOUNTS.owner.email)

    await page.goto('/ajustes/roles')

    await expect(page.getByText('devices.manage')).toBeVisible()
    await expect(page.getByText('Solo propietario').first()).toBeVisible()
  })

  test('the owner generates a pairing code for a tablet', async ({ page }) => {
    await signInAs(page, ACCOUNTS.owner.email)
    await page.goto('/ajustes/dispositivos')

    await page.getByLabel('Nombre del dispositivo').fill('Tablet de barra')
    await page.getByRole('button', { name: 'Generar código' }).click()

    await expect(page.getByText(/\d{3}\s?-?\s?\d{3}/).first()).toBeVisible()
  })

  test('the API refuses the admin calls to a floor member', async ({ page }) => {
    await signInAs(page, ACCOUNTS.floor.email)

    const statuses = await page.evaluate(async () => {
      const paths = ['staff', 'roles', 'devices']
      const answers = await Promise.all(
        paths.map((p) => fetch(`/api/v1/${p}`, { credentials: 'include' })),
      )
      return answers.map((a) => a.status)
    })

    expect(statuses).toEqual([403, 403, 403])
  })

  test('a floor member who opens the team page is told there is no access', async ({ page }) => {
    await signInAs(page, ACCOUNTS.floor.email)

    await page.goto('/ajustes/equipo')

    await expect(page.getByRole('heading', { level: 1, name: 'Sin acceso' })).toBeVisible()
  })
})
