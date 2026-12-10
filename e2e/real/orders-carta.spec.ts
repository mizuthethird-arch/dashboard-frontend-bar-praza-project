import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { ACCOUNTS, openLogin, signInWithPassword } from './support'

const DISH = 'Disponible: Pulpo á feira'

/**
 * Opens a table ticket through the API with the page's staff cookies, adds the first available dish
 * and sends it to the kitchen, which announces the order on the console stream. Returns its number.
 */
async function sendTicketToKitchen(page: Page): Promise<string> {
  return page.evaluate(
    async (keys) => {
      const csrf = decodeURIComponent(document.cookie.match(/__Host-bp_csrf=([^;]+)/)?.[1] ?? '')
      const post = async (path: string, key: string, body?: unknown) => {
        const response = await fetch(`/api/v1${path}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
            'Idempotency-Key': key,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
        return (await response.json()) as { id: string; number: string }
      }
      type Dish = { is_available: boolean; variants: { id: string }[] }
      const menu = (await (await fetch('/api/v1/menu')).json()) as {
        categories: { items: Dish[] }[]
      }
      const dish = menu.categories
        .flatMap((category) => category.items)
        .find((item) => item.is_available && item.variants.length > 0)
      const ticket = await post('/staff/orders', keys[0], { channel: 'table', table_id: 'mesa-4' })
      await post(`/orders/${ticket.id}/items`, keys[1], {
        items: [{ variant_id: dish?.variants[0]?.id, qty: 1 }],
      })
      await post(`/orders/${ticket.id}/send-to-kitchen`, keys[2])
      return ticket.number
    },
    [randomUUID(), randomUUID(), randomUUID()],
  )
}

test.describe('Pedidos de hoy and the Carta on the services', () => {
  test('a ticket sent to the kitchen shows up live and a sold-out dish reaches a second tab', async ({
    browser,
  }) => {
    const context = await browser.newContext()
    const first = await context.newPage()
    await openLogin(first)
    await signInWithPassword(first, ACCOUNTS.owner.email)
    await first.waitForURL(ACCOUNTS.owner.home)

    const orders = first.getByRole('region', { name: 'Pedidos de hoy' })
    await expect(
      orders.getByRole('table').or(orders.getByText('Aún no hay pedidos hoy')),
    ).toBeVisible()
    await expect(orders.getByRole('button', { name: 'Reintentar' })).toHaveCount(0)

    const second = await context.newPage()
    await second.goto('/dashboard')
    const number = await sendTicketToKitchen(second)
    await expect(orders.getByRole('rowheader', { name: `#${number}` })).toBeVisible({
      timeout: 5000,
    })
    await expect(orders.getByText('ABIERTO').first()).toBeVisible()

    const firstBox = first.getByRole('checkbox', { name: DISH })
    const secondBox = second.getByRole('checkbox', { name: DISH })
    await expect(secondBox).toBeVisible()
    if (!(await firstBox.isChecked())) await firstBox.click()
    await expect(secondBox).toBeChecked({ timeout: 5000 })

    await firstBox.click()
    await expect(secondBox).not.toBeChecked({ timeout: 5000 })
    await second.reload()
    await expect(second.getByRole('checkbox', { name: DISH })).not.toBeChecked()

    await first.getByRole('checkbox', { name: DISH }).click()
    await expect(secondBox).toBeChecked({ timeout: 5000 })
    await context.close()
  })
})
