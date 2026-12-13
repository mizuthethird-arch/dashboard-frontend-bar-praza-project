import { expect, test } from '@playwright/test'
import { ACCOUNTS, openLogin, signInWithPassword } from './support'

test.describe('Hoy en la praza on the services', () => {
  test('shows the KPIs and a pause reaches a second tab', async ({ browser }) => {
    const context = await browser.newContext()
    const first = await context.newPage()
    await openLogin(first)
    await signInWithPassword(first, ACCOUNTS.owner.email)
    await first.waitForURL(ACCOUNTS.owner.home)

    await expect(first.getByRole('region', { name: 'Pedidos hoy' })).toBeVisible()
    await expect(first.getByRole('region', { name: 'Ticket medio' })).toBeVisible()
    await expect(first.getByRole('region', { name: 'Horario de pedidos' })).toBeVisible()

    await expect(first.locator('main').getByText(/PEDIDOS (ABIERTOS|PAUSADOS)/)).toBeVisible()
    const resume = first.getByRole('button', { name: 'Reanudar pedidos' })
    if (await resume.isVisible()) await resume.click()
    await expect(first.locator('main').getByText('PEDIDOS ABIERTOS')).toBeVisible()

    const second = await context.newPage()
    await second.goto('/dashboard')
    await expect(second.locator('main').getByText('PEDIDOS ABIERTOS')).toBeVisible()

    await first.getByRole('button', { name: 'Pausar pedidos' }).click()
    await first.getByRole('button', { name: '15 min' }).click()

    await expect(second.locator('main').getByText(/PEDIDOS PAUSADOS/)).toBeVisible({
      timeout: 5000,
    })

    await first.getByRole('button', { name: 'Reanudar pedidos' }).click()
    await expect(second.locator('main').getByText('PEDIDOS ABIERTOS')).toBeVisible({
      timeout: 5000,
    })
    await context.close()
  })
})
