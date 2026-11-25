import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Ana Ruiz' },
  staff: { id: 's-1', venueId: 'v-1', role: 'owner' },
}
const PRIVATE_PATHS = ['/api/', '/auth/magic', '/auth/reset']

// Routed on the context, not the page: requests the service worker makes are seen there too.
async function answerSignedIn(context: BrowserContext) {
  await context.route('**/api/v1/staff/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SESSION) }),
  )
}

/**
 * Waits for the worker to install, then reloads: a worker controls only the pages it finds
 * when it starts, so the reload is the first page it serves.
 */
async function openUnderWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.reload()
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
}

async function cachedUrls(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      const requests = await (await caches.open(name)).keys()
      urls.push(...requests.map((request) => request.url))
    }
    return urls
  })
}

test('after sign-in and dashboard use, Cache Storage holds no API or auth response', async ({
  page,
  context,
}) => {
  await answerSignedIn(context)
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeVisible()
  await openUnderWorker(page)
  await expect(page.getByText('71,50 €')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar pedidos' }).click()
  await page.keyboard.press('Escape')
  await page.goto('/auth/magic#token=abc')
  await page.goto('/auth/reset#token=abc')
  await page.goto('/dashboard')
  await expect(page.getByText('71,50 €')).toBeVisible()

  const urls = await cachedUrls(page)
  expect(urls.length).toBeGreaterThan(0)
  for (const url of urls) {
    const path = new URL(url).pathname
    for (const forbidden of PRIVATE_PATHS) expect(path).not.toContain(forbidden)
  }
})

for (const path of ['/auth/magic', '/auth/reset']) {
  test(`${path} always comes from the network, never from the navigation fallback`, async ({
    page,
    context,
  }) => {
    await answerSignedIn(context)
    await page.goto('/dashboard')
    await openUnderWorker(page)

    const response = await page.goto(`${path}#token=abc`)

    expect(response?.fromServiceWorker()).toBe(false)
  })
}

test('API calls go to the network even when the page is under the worker', async ({
  page,
  context,
}) => {
  await answerSignedIn(context)
  await page.goto('/dashboard')
  await openUnderWorker(page)

  const status = await page.evaluate(async () => (await fetch('/api/v1/staff/auth/me')).status)
  const cached = await page.evaluate(() => caches.match('/api/v1/staff/auth/me'))

  expect(status).toBe(200)
  expect(cached).toBeUndefined()
})
